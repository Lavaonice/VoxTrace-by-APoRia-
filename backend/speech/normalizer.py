from __future__ import annotations

import difflib
import re
import unicodedata
from typing import Any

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
        return float(value)
    except (TypeError, ValueError):
        return None


def align_transcript_candidates(
    reference_text: str, recognized_text: str | None
) -> list[dict[str, Any]]:
    """
    Deterministic reference-vs-transcript alignment to surface candidate
    insertions/deletions/substitutions separately from Azure ErrorType flags.
    """
    if not recognized_text:
        return []
    ref_tokens = [
        normalize_token(t) for t in reference_text.split() if normalize_token(t)
    ]
    rec_tokens = [
        normalize_token(t) for t in recognized_text.split() if normalize_token(t)
    ]
    if not ref_tokens or not rec_tokens:
        return []

    matcher = difflib.SequenceMatcher(a=ref_tokens, b=rec_tokens)
    candidates: list[dict[str, Any]] = []
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            continue
        candidates.append(
            {
                "op": tag,
                "source": "transcript_alignment",
                "reference_tokens": ref_tokens[i1:i2],
                "recognized_tokens": rec_tokens[j1:j2],
                "ref_span": [i1, i2],
                "rec_span": [j1, j2],
            }
        )
    return candidates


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

    if status_override and status_override != "succeeded":
        return {
            "schema_version": "assessment/1",
            "assessment_id": assessment_id,
            "session_id": session_id,
            "locale": locale,
            "reference": {"passage_id": passage_id, "version": passage_version},
            "source": {
                "provider": "azure_speech",
                "region": provider_region,
                "config": {
                    "scale": "HundredMark",
                    "granularity": "Phoneme",
                    "miscue": True,
                    "alphabet": "SAPI",
                },
            },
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

    rec_status = raw_json.get("RecognitionStatus")
    nbest = raw_json.get("NBest")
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

    recognized_text = raw_json.get("DisplayText") or best.get("Display")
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

        normalized_words.append(
            {
                "index": idx,
                "surface": surface,
                "normalized": normalize_token(surface),
                "accuracy": _num_or_none(wpa.get("AccuracyScore")),
                "error_type": wpa.get("ErrorType"),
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

    alignment = align_transcript_candidates(reference_text, recognized_text)
    if alignment:
        warnings.append(
            "Transcript alignment detected difference(s) from reference text; check separately from Azure ErrorType flags."
        )

    return {
        "schema_version": "assessment/1",
        "assessment_id": assessment_id,
        "session_id": session_id,
        "locale": locale,
        "reference": {"passage_id": passage_id, "version": passage_version},
        "source": {
            "provider": "azure_speech",
            "region": provider_region,
            "config": {
                "scale": "HundredMark",
                "granularity": "Phoneme",
                "miscue": True,
                "alphabet": "SAPI",
            },
        },
        "status": "succeeded",
        "capture_mode": capture_mode,
        "recognized_text": recognized_text,
        "duration_ms": _ticks_to_ms(raw_json.get("Duration")),
        "metrics": {
            "accuracy": _num_or_none(pa.get("AccuracyScore")),
            "fluency": _num_or_none(pa.get("FluencyScore")),
            "completeness": _num_or_none(pa.get("CompletenessScore")),
            "pronunciation": _num_or_none(pa.get("PronScore")),
            "prosody": _num_or_none(pa.get("ProsodyScore")),
        },
        "quality": {
            "snr_db": _num_or_none(raw_json.get("SNR")),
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
