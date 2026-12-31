"""Whole-recording estimates from original Azure continuous result segments."""
from __future__ import annotations

import math
from statistics import mean
from typing import Any

from backend.speech.alignment import align_units, comparison_units

CONTINUOUS_SCHEMA = "azure-continuous/1"
TICKS_PER_MS = 10_000


def _number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
        return number if math.isfinite(number) else None
    except (ValueError, TypeError):
        return None


def _score(value: Any) -> float | None:
    number = _number(value)
    return number if number is not None and 0 <= number <= 100 else None


def _pa(obj: dict[str, Any]) -> dict[str, Any]:
    value = obj.get("PronunciationAssessment")
    return value if isinstance(value, dict) else {}


def _interval(obj: dict[str, Any]) -> tuple[float, float] | None:
    start, duration = _number(obj.get("Offset")), _number(obj.get("Duration"))
    if start is None or duration is None or start < 0 or duration <= 0:
        return None
    return start, start + duration


def _union_duration(intervals: list[tuple[float, float]]) -> float:
    total = 0.0
    end = -1.0
    for start, stop in sorted(intervals):
        total += max(0.0, stop - max(start, end))
        end = max(end, stop)
    return total


def aggregate_continuous(raw: dict[str, Any], reference: str, locale: str) -> dict[str, Any]:
    """Return a normalization-only view; never overwrite the original raw segments."""
    if raw.get("completed") is not True:
        raise ValueError("Continuous result did not complete.")
    segments = raw.get("segments")
    if not isinstance(segments, list) or not segments:
        raise ValueError("No successfully recognized segments.")
    for segment in segments:
        if (not isinstance(segment, dict) or segment.get("RecognitionStatus") not in ("Success", 0)
                or not isinstance(segment.get("NBest"), list) or not segment["NBest"]
                or not isinstance(segment["NBest"][0], dict)):
            raise ValueError("Invalid recognized segment; cannot score a partial transcript.")
    segments = sorted(segments, key=lambda s: _number(s.get("Offset")) or 0.0)
    words: list[dict[str, Any]] = []
    lexical_parts: list[str] = []
    display_parts: list[str] = []
    word_units: list[str] = []
    word_spans: list[tuple[int, int]] = []
    segment_intervals = []
    all_prosody = []
    for seg in segments:
        best = seg["NBest"][0]
        raw_words = best.get("Words")
        if raw_words is None:
            raw_words = []
        if not isinstance(raw_words, list) or any(not isinstance(w, dict) for w in raw_words):
            raise ValueError("Malformed Azure word data.")
        spoken = [w for w in raw_words if _pa(w).get("ErrorType") != "Omission"]
        display = seg.get("DisplayText") or best.get("Display") or ""
        lexical = best.get("Lexical") or " ".join(str(w.get("Word", "")) for w in spoken) or display
        if not isinstance(lexical, str) or not comparison_units(lexical, locale):
            raise ValueError("Recognized segment has no usable transcript.")
        lexical_parts.append(lexical)
        display_parts.append(str(display or lexical))
        for word in spoken:
            start = len(word_units)
            word_units.extend(comparison_units(str(word.get("Word", "")), locale))
            word_spans.append((start, len(word_units)))
            words.append(word)
        segment_intervals.append(_interval(seg))
        all_prosody.append(_score(_pa(best).get("ProsodyScore")))

    lexical = " ".join(lexical_parts)
    lexical_units = comparison_units(lexical, locale)
    reference_units = comparison_units(reference, locale)
    unit = "character" if locale in ("zh-CN", "ja-JP") else "word"
    alignment = align_units(reference_units, lexical_units, unit=unit)
    # Word timings/scores refer to provider Words, not necessarily the lexical transcript.
    # Require an exact mapping to both transcript and reference before learning a target weakness.
    word_to_lexical = align_units(lexical_units, word_units, unit=unit)["matches"]
    eligible: list[bool] = []
    accuracy_values: list[float] = []
    for w, (start, end) in zip(words, word_spans):
        pa = _pa(w)
        same = end > start and all(
            i in word_to_lexical and word_to_lexical[i] in alignment["matches"]
            for i in range(start, end)
        )
        score = _score(pa.get("AccuracyScore"))
        valid = same and pa.get("ErrorType") not in ("Omission", "Insertion") and _interval(w) is not None
        eligible.append(valid and score is not None)
        if valid and score is not None:
            accuracy_values.append(score)

    accuracy = mean(accuracy_values) if accuracy_values else None
    completeness = (100 * alignment["matched_count"] / len(reference_units)) if reference_units else None
    intervals = [_interval(w) for w in words]
    # Do not estimate fluency from partially timed words, or pretend segment gaps are speech.
    # Require every lexical unit to be covered by the word stream.
    fluency = None
    if (intervals and all(i is not None for i in intervals)
            and len(word_to_lexical) == len(word_units) == len(lexical_units)):
        timed = [i for i in intervals if i is not None]
        span = max(i[1] for i in timed) - min(i[0] for i in timed)
        if span > 0:
            fluency = min(100.0, 100 * _union_duration(timed) / span)

    valid_segments = [i for i in segment_intervals if i is not None]
    duration = (max(i[1] for i in valid_segments) - min(i[0] for i in valid_segments)
                if len(valid_segments) == len(segments) else None)
    prosody = None
    if (locale == "en-US" and len(valid_segments) == len(segments)
            and all(s is not None for s in all_prosody)):
        weights = [i[1] - i[0] for i in valid_segments]
        prosody = sum(s * w for s, w in zip(all_prosody, weights)) / sum(weights)

    pronunciation = None
    if all(x is not None for x in (accuracy, fluency, completeness)):
        values = sorted([accuracy, fluency, completeness] + ([prosody] if prosody is not None else []))
        weights = [0.4, 0.2, 0.2, 0.2] if prosody is not None else [0.6, 0.2, 0.2]
        pronunciation = sum(w * v for w, v in zip(weights, values))
    metrics = {k: round(v, 1) if v is not None else None for k, v in {
        "accuracy": accuracy, "fluency": fluency, "completeness": completeness,
        "pronunciation": pronunciation, "prosody": prosody,
    }.items()}
    return {
        "display_text": " ".join(display_parts),
        "lexical_text": lexical,
        "words": words,
        "memory_eligible": eligible,
        "alignment_candidates": alignment["candidates"],
        "alignment_summary": {k: alignment[k] for k in
                              ("reference_count", "recognized_count", "matched_count", "unit")},
        "metrics": metrics,
        "eligible_scored_word_count": len(accuracy_values),
        "provider_word_count": len(words),
        "duration_ticks": duration,
        "segment_count": len(segments),
        "audio_duration_ms": raw.get("audio_duration_ms"),
        "no_match_count": raw.get("no_match_count", 0),
    }
