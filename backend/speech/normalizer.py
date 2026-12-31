from __future__ import annotations

import math
import re
import unicodedata
from typing import Any

from backend.speech.aggregation import CONTINUOUS_SCHEMA, aggregate_continuous
from backend.speech.alignment import align_transcript

# Azure ticks are 100-nanosecond intervals: 10,000 ticks = 1 ms.
TICKS_PER_MS = 10_000.0

_PUNCT_RE = re.compile(r"[\s.,!?;:،。！？；：।\"'“”‘’()\[\]{}]+")


def normalize_token(text: str) -> str:
    """NFC-normalize and strip surrounding punctuation for comparison only."""
    nfc = unicodedata.normalize("NFC", text or "").strip()
    cleaned = _PUNCT_RE.sub("", nfc)
    return cleaned.casefold()


def _ticks_to_ms(value: Any) -> float | None:
    if value is None:
        return None
    try:
        return round(float(value) / TICKS_PER_MS, 1)
    except (TypeError, ValueError):
        return None


def _num_or_none(value: Any) -> float | None:
    """Preserve real zero (0 / 0.0); only map missing/non-numeric values to None."""
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
        return number if math.isfinite(number) else None
    except (TypeError, ValueError):
        return None


def align_transcript_candidates(
    reference_text: str, recognized_text: str | None, locale: str = "en-US",
) -> list[dict[str, Any]]:
    """Comparison-only findings, never provider ErrorType or acoustic evidence."""
    if not recognized_text:
        return []
    return align_transcript(reference_text, recognized_text, locale)["candidates"]


def normalize_azure_result(
    *,
    raw_json: dict[str, Any] | None,
    assessment_id: str,
    session_id: str,
    locale: str,
    passage_id: str,
    passage_version: int,
    reference_text: str,
    provider_region: str = "centralindia",
    capture_mode: str = "live_audio",
    status_override: str | None = None,
    error_message: str | None = None,
) -> dict[str, Any]:
    """
    Normalize a raw Azure Speech Pronunciation Assessment JSON payload into the
    provider-neutral `assessment/1` contract.

    Never fabricates labels for empty phoneme/syllable strings and never turns
    missing fields (e.g., omitted words) into zero scores.
    """
    warnings: list[str] = []
    continuous = isinstance(raw_json, dict) and raw_json.get("schema_version") == CONTINUOUS_SCHEMA
    aggregate: dict[str, Any] | None = None
    if continuous and (not status_override or status_override == "succeeded"):
        try:
            aggregate = aggregate_continuous(raw_json, reference_text, locale)
        except ValueError as exc:
            status_override, error_message = "malformed", str(exc)

    source = {
        "provider": "azure_speech",
        "region": provider_region,
        "config": {
            "scale": "HundredMark", "granularity": "Phoneme",
            "miscue": not continuous, "alphabet": "SAPI",
            "recognition_mode": "continuous" if continuous else "single_shot",
        },
    }
    if continuous:
        source["config"]["miscue_source"] = "transcript_alignment"

    if status_override and status_override != "succeeded":
        return {
            "schema_version": "assessment/1",
            "assessment_id": assessment_id,
            "session_id": session_id,
            "locale": locale,
            "reference": {"passage_id": passage_id, "version": passage_version},
            "source": source,
            "metric_sources": {},
            "audio_duration_ms": raw_json.get("audio_duration_ms") if continuous else None,
            "status": status_override,
            "error": error_message,
            "capture_mode": capture_mode,
            "recognized_text": None,
            "duration_ms": None,
            "metrics": {
                "accuracy": None,
                "fluency": None,
                "completeness": None,
                "pronunciation": None,
                "prosody": None,
            },
            "quality": {"snr_db": None, "asr_confidence": None, "status": "unavailable"},
            "coverage": {
                "named_phoneme": False,
                "syllables_key_present": False,
                "named_syllable": False,
                "grapheme_labels": False,
            },
            "words": [],
            "transcript_alignment_candidates": [],
            "warnings": [error_message] if error_message else [],
        }

    if not isinstance(raw_json, dict):
        return normalize_azure_result(
            raw_json=None,
            assessment_id=assessment_id,
            session_id=session_id,
            locale=locale,
            passage_id=passage_id,
            passage_version=passage_version,
            reference_text=reference_text,
            provider_region=provider_region,
            capture_mode=capture_mode,
            status_override="malformed",
            error_message="Provider response was missing or not a JSON object.",
        )

    # This is an in-memory normalization view only. The raw continuous envelope
    # (including all provider segments) is stored unchanged by the API route.
    view = raw_json
    if aggregate is not None:
        view = {
            "RecognitionStatus": "Success",
            "DisplayText": aggregate["display_text"],
            "Duration": aggregate["duration_ticks"],
            "NBest": [{"Words": aggregate["words"], "PronunciationAssessment": {}}],
        }
        warnings.append("Whole-recording metrics are VoxTrace estimates, not native Azure aggregate scores. Completeness is transcript reference coverage; fluency is a timing-based speech-continuity estimate.")
        if aggregate["no_match_count"]:
            warnings.append("Azure reported one or more unrecognized intervals; transcript differences may reflect recognition failure.")
        if aggregate["alignment_summary"]["unit"] == "character":
            warnings.append("Chinese/Japanese alignment uses character coverage, not validated word segmentation.")

    rec_status = view.get("RecognitionStatus")
    nbest = view.get("NBest")
    if rec_status != "Success" or not isinstance(nbest, list) or not nbest:
        return normalize_azure_result(
            raw_json=None,
            assessment_id=assessment_id,
            session_id=session_id,
            locale=locale,
            passage_id=passage_id,
            passage_version=passage_version,
            reference_text=reference_text,
            provider_region=provider_region,
            capture_mode=capture_mode,
            status_override="no_match" if rec_status == "NoMatch" else "failed",
            error_message=f"RecognitionStatus={rec_status!r} with no usable NBest result.",
        )

    best = nbest[0] if isinstance(nbest[0], dict) else {}
    pa = best.get("PronunciationAssessment")
    pa = pa if isinstance(pa, dict) else {}

    recognized_text = view.get("DisplayText") or best.get("Display")
    raw_words = best.get("Words")
    raw_words = raw_words if isinstance(raw_words, list) else []

    named_phoneme = False
    named_syllable = False
    grapheme_labels = False
    syllables_key_present = False
    unnamed_phoneme_slots = 0

    normalized_words: list[dict[str, Any]] = []
    for idx, w in enumerate(raw_words):
        if not isinstance(w, dict):
            continue
        wpa = w.get("PronunciationAssessment")
        wpa = wpa if isinstance(wpa, dict) else {}
        surface = str(w.get("Word", ""))

        # Syllables: distinguish absent key vs empty list vs populated entries
        syllables_raw = w.get("Syllables")
        syllables_out: list[dict[str, Any]] | None
        if syllables_raw is None:
            syllables_out = None
        else:
            syllables_key_present = True
            syllables_out = []
            for s_idx, s in enumerate(syllables_raw if isinstance(syllables_raw, list) else []):
                if not isinstance(s, dict):
                    continue
                spa = s.get("PronunciationAssessment")
                spa = spa if isinstance(spa, dict) else {}
                s_lbl = s.get("Syllable") or ""
                g_lbl = s.get("Grapheme") or ""
                if s_lbl:
                    named_syllable = True
                    label_source = "provider_named"
                elif g_lbl:
                    grapheme_labels = True
                    label_source = "written_fragment"
                else:
                    label_source = "unlabeled_slot"
                syllables_out.append(
                    {
                        "index": s_idx,
                        "syllable": s_lbl if s_lbl else None,
                        "grapheme": g_lbl if g_lbl else None,
                        "label_source": label_source,
                        "accuracy": _num_or_none(spa.get("AccuracyScore")),
                        "offset_ms": _ticks_to_ms(s.get("Offset")),
                        "duration_ms": _ticks_to_ms(s.get("Duration")),
                    }
                )

        # Phonemes: keep unnamed slots as label=None, label_source="unlabeled_slot"
        phonemes_raw = w.get("Phonemes")
        phonemes_out: list[dict[str, Any]] = []
        if isinstance(phonemes_raw, list):
            for p_idx, p in enumerate(phonemes_raw):
                if not isinstance(p, dict):
                    continue
                ppa = p.get("PronunciationAssessment")
                ppa = ppa if isinstance(ppa, dict) else {}
                p_lbl = p.get("Phoneme") or ""
                if p_lbl:
                    named_phoneme = True
                    p_source = "provider_named"
                else:
                    unnamed_phoneme_slots += 1
                    p_source = "unlabeled_slot"
                phonemes_out.append(
                    {
                        "index": p_idx,
                        "label": p_lbl if p_lbl else None,
                        "label_source": p_source,
                        "accuracy": _num_or_none(ppa.get("AccuracyScore")),
                        "offset_ms": _ticks_to_ms(p.get("Offset")),
                        "duration_ms": _ticks_to_ms(p.get("Duration")),
                    }
                )

        error_type = wpa.get("ErrorType")
        memory_eligible = (
            aggregate["memory_eligible"][idx] if aggregate is not None
            else error_type not in ("Omission", "Insertion")
        )
        normalized_words.append(
            {
                "index": idx,
                "surface": surface,
                "normalized": normalize_token(surface),
                "accuracy": _num_or_none(wpa.get("AccuracyScore")),
                "error_type": (None if continuous and error_type in ("Omission", "Insertion") else error_type),
                "evidence_kind": "provider_observed",
                "memory_eligible": memory_eligible,
                "offset_ms": _ticks_to_ms(w.get("Offset")),
                "duration_ms": _ticks_to_ms(w.get("Duration")),
                "syllables": syllables_out,
                "phonemes": phonemes_out,
            }
        )

    if unnamed_phoneme_slots > 0 and not named_phoneme:
        warnings.append(
            f"Provider returned {unnamed_phoneme_slots} unnamed phoneme slots; sound identities are unavailable."
        )
    if not syllables_key_present:
        warnings.append("Provider did not return a Syllables field for this locale/response.")

    if locale == "ps-AF":
        warnings.append(
            "Experimental locale (ps-AF): provider ASR confidence may remain fixed regardless of pronunciation quality."
        )
    elif locale == "fa-IR":
        warnings.append(
            "Experimental locale (fa-IR): verify opening word capture; baseline synthetic test clipped initial token."
        )

    alignment = (aggregate["alignment_candidates"] if aggregate is not None else
                 align_transcript_candidates(reference_text, best.get("Lexical") or recognized_text, locale))
    if alignment:
        warnings.append(
            "Transcript alignment detected difference(s) from reference text; check separately from Azure ErrorType flags."
        )

    metrics = aggregate["metrics"] if aggregate is not None else {
        "accuracy": _num_or_none(pa.get("AccuracyScore")),
        "fluency": _num_or_none(pa.get("FluencyScore")),
        "completeness": _num_or_none(pa.get("CompletenessScore")),
        "pronunciation": _num_or_none(pa.get("PronScore")),
        "prosody": _num_or_none(pa.get("ProsodyScore")),
    }
    return {
        "schema_version": "assessment/1",
        "assessment_id": assessment_id,
        "session_id": session_id,
        "locale": locale,
        "reference": {"passage_id": passage_id, "version": passage_version},
        "source": source,
        "metric_sources": {
            k: ("voxtrace_derived" if continuous else "azure_speech")
            for k, value in metrics.items() if value is not None
        },
        "audio_duration_ms": aggregate["audio_duration_ms"] if aggregate is not None else None,
        "segment_count": aggregate["segment_count"] if aggregate is not None else 1,
        "alignment_summary": aggregate["alignment_summary"] if aggregate is not None else None,
        "lexical_text": aggregate["lexical_text"] if aggregate is not None else best.get("Lexical"),
        "metric_methods": ({
            "accuracy": "mean_reference_aligned_provider_word_accuracy",
            "completeness": "exact_reference_transcript_coverage",
            "fluency": "timed_word_union_over_speech_span",
            "pronunciation": "weighted_sorted_component_estimates",
            "prosody": "duration_weighted_segment_prosody",
        } if aggregate is not None else {}),
        "accuracy_coverage": ({
            "eligible_scored_word_count": aggregate["eligible_scored_word_count"],
            "provider_word_count": aggregate["provider_word_count"],
        } if aggregate is not None else None),
        "status": "succeeded",
        "capture_mode": capture_mode,
        "recognized_text": recognized_text,
        "duration_ms": _ticks_to_ms(view.get("Duration")),
        "metrics": metrics,
        "quality": {
            "snr_db": _num_or_none(view.get("SNR")),
            "asr_confidence": _num_or_none(best.get("Confidence")),
            "status": "unvalidated",
        },
        "coverage": {
            "named_phoneme": named_phoneme,
            "syllables_key_present": syllables_key_present,
            "named_syllable": named_syllable,
            "grapheme_labels": grapheme_labels,
        },
        "words": normalized_words,
        "transcript_alignment_candidates": alignment,
        "warnings": warnings,
    }
