"""Deterministic transcript alignment. Text mismatches are not acoustic labels."""
from __future__ import annotations

import difflib
import unicodedata
from typing import Any


def comparison_units(text: str, locale: str) -> list[str]:
    """Use character units for unspaced CJK; otherwise orthographic word units.

    NFC and punctuation normalization are comparison-only. Deliberately do not
    equate homophones, spelling variants, numerals or different scripts.
    """
    text = unicodedata.normalize("NFC", text).casefold()
    cjk = locale in ("zh-CN", "ja-JP")
    units: list[str] = []
    current = ""
    for char in text:
        category = unicodedata.category(char)
        if char in "'’‐‑-" and not cjk:
            # Internal apostrophes/hyphens are ignored for token comparison.
            continue
        if category[0] in ("L", "N", "M"):
            if cjk:
                if category[0] == "M" and units:
                    units[-1] += char
                else:
                    units.append(char)
            else:
                current += char
        elif current:
            units.append(current)
            current = ""
    if current:
        units.append(current)
    return units


def align_units(reference: list[str], recognized: list[str], *, unit: str) -> dict[str, Any]:
    """Return conservative exact-match coverage and explicit candidate differences."""
    candidates: list[dict[str, Any]] = []
    # Disable the popular-token heuristic: repeats are legitimate reading exercises.
    matches: dict[int, int] = {}
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(
        None, reference, recognized, autojunk=False
    ).get_opcodes():
        if tag == "equal":
            matches.update({j: i for i, j in zip(range(i1, i2), range(j1, j2))})
        else:
            candidates.append({
                "op": tag,
                "source": "transcript_alignment",
                "evidence_kind": "alignment_candidate",
                "memory_eligible": False,
                "unit": unit,
                "reference_tokens": reference[i1:i2],
                "recognized_tokens": recognized[j1:j2],
                "ref_span": [i1, i2],
                "rec_span": [j1, j2],
            })
    return {"candidates": candidates, "matches": matches,
            "reference_count": len(reference), "recognized_count": len(recognized),
            "matched_count": len(matches), "unit": unit}


def align_transcript(reference: str, recognized: str, locale: str) -> dict[str, Any]:
    return align_units(comparison_units(reference, locale),
                       comparison_units(recognized, locale),
                       unit="character" if locale in ("zh-CN", "ja-JP") else "word")
