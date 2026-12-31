from __future__ import annotations

import re
from typing import Any

from backend.llm.adapter import LLMError, MultiProviderLLMClient, extract_json_object

PG_SYSTEM_PROMPT = """You are PG (Passage Generator) for VoxTrace.
You are a stateless, READ-ONLY content generator — NOT a memory agent and NEVER allowed to modify memory.
Generate one natural, engaging, multi-sentence read-aloud practice passage in the requested target locale, regional variety, topic, and difficulty.
Regional variety rules:
- For en-GB, use natural British English spelling and phrasing (e.g., colour, organise, autumn, flat).
- For en-IN, use natural standard Indian English phrasing and relatable everyday context.
- For en-US, use natural American English spelling and phrasing.
Length & quality rules (CRITICAL):
- Hit the requested target_length_words strictly within min_words..max_words (count space-separated words; for zh-CN/ja-JP write a rich passage of equivalent reading length).
- Follow target_sentences (e.g., Short: 1-2 sentences, Medium: 3-4 sentences, Long: 5-7 connected sentences).
- NEVER stop after a single short sentence when Medium or Long is requested.
- NEVER repeat the same clause, sentence structure, or generic template (e.g., do not repeat the same phrase twice).
- Use any recurring pronunciation weaknesses (from AMA) and active learner goals/preferences (from UMA) naturally — weave a target word in at most 1-2 times inside a coherent story/paragraph.
- Never fabricate weaknesses when the committed report has none.
Return ONLY valid JSON:
{
  "text": "passage strictly in the target language",
  "meaning_en": "English translation (or same text if target is English)",
  "target_features": ["short description of targeted words/focus"],
  "rationale": "1 short sentence explaining how committed memory shaped this passage"
}"""

TONGUE_TWISTER_SYSTEM_PROMPT = """You are PG (Passage Generator) for VoxTrace in TONGUE TWISTER mode.
You are a stateless, READ-ONLY content generator — NOT a memory agent and NEVER allowed to modify memory.
Generate an ORIGINAL, fun, playful, read-aloud TONGUE TWISTER in the requested target locale, regional variety, optional topic, and difficulty level.
Difficulty scaling (CRITICAL — match `difficulty` strictly):
- beginner: Simple everyday vocabulary, clear single-sound alliteration (e.g. s/sh, p/b, or gentle vowel rhythm), easy pacing, no rare words.
- intermediate: Denser consonant clusters, alternating minimal-pair sounds (e.g. r/l, s/z/sh, th/t/d, ch/j, or locale equivalents), brisk rhythmic cadence.
- advanced: High-speed multi-pattern phonetic twists, intricate overlapping consonant clusters, tricky stress shifts, and challenging polysyllabic sound sequences (while staying 100% pronounceable and natural).
Regional variety rules:
- For en-GB, use natural British English spelling and phrasing (e.g., colour, organise, autumn, flat).
- For en-IN, use natural standard Indian English phrasing and relatable everyday context.
- For en-US, use natural American English spelling and phrasing.
Length & quality rules (CRITICAL):
- Hit the requested target_length_words strictly within min_words..max_words (count space-separated words; for zh-CN/ja-JP write an equivalent reading length).
- Follow target_sentences (for Medium/Long, weave a multi-sentence escalating tongue-twister story/sequence — NOT one short phrase copied over and over).
- Alliteration and tricky recurring SOUNDS are encouraged, but NEVER copy-paste the exact same sentence twice verbatim.
- If committed memory includes pronunciation weaknesses (from AMA) or active goals (from UMA), creatively target those sounds/words naturally. Never fabricate weaknesses when memory has none.
Return ONLY valid JSON:
{
  "text": "tongue twister strictly in the target language",
  "meaning_en": "English translation (or same text if target is English)",
  "target_features": ["short description of targeted sound contrasts / twists"],
  "rationale": "1 short sentence explaining the sound twist and how difficulty/memory shaped it"
}"""

_DIFFICULTY_TWISTER_GUIDANCE: dict[str, str] = {
    "beginner": "Simple everyday words, one gentle recurring sound pattern, comfortable pacing.",
    "intermediate": "Alternating minimal-pair sounds and moderate consonant clusters with brisk rhythm.",
    "advanced": "Dense overlapping phonetic twists, tricky consonant clusters, rapid stress shifts, and longer polysyllabic words.",
}

_SENTENCE_SPLIT_RE = re.compile(r"[.!?।！？]+")
_CJK_LOCALES = frozenset({"zh-CN", "ja-JP"})


class PassageGenerationError(RuntimeError):
    """Raised when live passage generation fails across primary and fallback LLMs."""


def _count_words(text: str) -> int:
    return len([tok for tok in (text or "").strip().split() if tok])


def _sentence_range(target_words: int) -> str:
    if target_words <= 28:
        return "1-2 sentences"
    if target_words <= 65:
        return "3-4 sentences"
    return "5-7 connected sentences"


def _quality_issue(text: str, locale: str, target_words: int) -> str | None:
    """Return a short reason if generated text is far too short or repeats sentences verbatim."""
    cleaned = (text or "").strip()
    if not cleaned:
        return "empty"

    if locale in _CJK_LOCALES:
        # CJK scripts are unspaced; require reasonable character density (~1.3 chars per English word min).
        non_ws = re.sub(r"\s+", "", cleaned)
        min_chars = max(10, int(target_words * 0.9))
        if len(non_ws) < min_chars:
            return f"too_short ({len(non_ws)} chars < {min_chars} min)"
    else:
        wc = _count_words(cleaned)
        min_words = max(6, int(target_words * 0.65))
        if wc < min_words:
            return f"too_short ({wc} words < {min_words} min)"

    sentences = [
        re.sub(r"\s+", " ", s.strip().casefold())
        for s in _SENTENCE_SPLIT_RE.split(cleaned)
        if len(s.strip()) >= 8
    ]
    if len(sentences) >= 2 and len(set(sentences)) < len(sentences):
        return "repetitive_sentences"
    return None


def _try_generate(
    *,
    llm: MultiProviderLLMClient,
    provider: str,
    model_id: str,
    system_prompt: str,
    payload: dict[str, Any],
) -> tuple[dict[str, Any] | None, dict[str, Any]]:
    meta: dict[str, Any] = {
        "provider": provider,
        "model_id": model_id,
        "latency_ms": 0.0,
        "usage": None,
        "llm_error": None,
    }
    if not llm.is_provider_configured(provider) or model_id == "deterministic/fallback":
        meta["llm_error"] = "LLM provider not configured."
        return None, meta

    resp = llm.complete_json(
        provider=provider,
        model_id=model_id,
        system_prompt=system_prompt,
        user_payload=payload,
        max_tokens=1200,
        temperature=0.65 if system_prompt is TONGUE_TWISTER_SYSTEM_PROMPT else 0.55,
        disable_reasoning=True,
    )
    meta["provider"] = resp.provider
    meta["model_id"] = resp.model_id
    meta["latency_ms"] = resp.latency_ms
    meta["usage"] = resp.usage
    meta["llm_error"] = resp.error
    if resp.used_fallback:
        return None, meta

    try:
        parsed = extract_json_object(resp.content)
        if not str(parsed.get("text", "")).strip():
            raise LLMError("PG returned empty passage text.")
        return parsed, meta
    except LLMError as exc:
        meta["llm_error"] = str(exc)
        return None, meta


def _word_distance_score(text: str, locale: str, target_words: int) -> float:
    cleaned = (text or "").strip()
    if locale in _CJK_LOCALES:
        return abs(len(re.sub(r"\s+", "", cleaned)) - target_words * 1.4)
    return abs(_count_words(cleaned) - target_words)


def generate_adaptive_passage(
    *,
    llm: MultiProviderLLMClient,
    locale: str,
    difficulty: str = "beginner",
    target_length_words: int = 24,
    topic: str | None = None,
    style: str = "passage",
    provider: str = "openrouter",
    model_id: str = "nvidia/nemotron-3.5-lightning:free",
    paid_fallback_model: str | None = None,
    historical_report: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Stateless read-only Passage Generator (PG).
    Supports `style="passage"` (default) and `style="tongue_twister"`.
    Does NOT receive MemoryService or DB write access.
    Tries the primary model first. Retries once with the paid fallback model if
    primary fails OR returns a draft that is way too short / repetitive.
    Raises PassageGenerationError if no live LLM response succeeds (no hardcoded fallback).
    """
    effective_style = "tongue_twister" if style == "tongue_twister" else "passage"
    system_prompt = (
        TONGUE_TWISTER_SYSTEM_PROMPT
        if effective_style == "tongue_twister"
        else PG_SYSTEM_PROMPT
    )
    bounded_words = max(6, min(int(target_length_words), 200))
    min_words = max(6, int(round(bounded_words * 0.8)))
    max_words = max(min_words + 4, int(round(bounded_words * 1.2)))
    based_on_revision = historical_report["revision"] if historical_report else 0
    referenced_memory_ids = (
        historical_report.get("referenced_memory_ids", []) if historical_report else []
    )
    payload: dict[str, Any] = {
        "style": effective_style,
        "locale": locale,
        "difficulty": difficulty,
        "target_length_words": bounded_words,
        "min_words": min_words,
        "max_words": max_words,
        "target_sentences": _sentence_range(bounded_words),
        "topic": topic,
        "committed_memory": {
            "revision": based_on_revision,
            "active_preferences": (historical_report or {}).get("active_preferences", {}),
            "active_goals": (historical_report or {}).get("active_goals", []),
            "active_hypotheses": (historical_report or {}).get("active_hypotheses", []),
        },
    }
    if effective_style == "tongue_twister":
        payload["tongue_twister_difficulty_guide"] = _DIFFICULTY_TWISTER_GUIDANCE.get(
            difficulty, _DIFFICULTY_TWISTER_GUIDANCE["intermediate"]
        )

    body, meta = _try_generate(
        llm=llm,
        provider=provider,
        model_id=model_id,
        system_prompt=system_prompt,
        payload=payload,
    )
    issue = (
        _quality_issue(str(body.get("text", "")), locale, bounded_words)
        if body is not None
        else "failed"
    )
    used_paid_fallback = False

    has_paid_fallback = bool(
        paid_fallback_model
        and paid_fallback_model.strip()
        and paid_fallback_model.strip() != model_id
    )
    if issue is not None and has_paid_fallback:
        retry_payload = dict(payload)
        if body is not None:
            kind_label = "tongue twister" if effective_style == "tongue_twister" else "passage"
            retry_payload["length_warning"] = (
                f"Previous draft failed quality check ({issue}). "
                f"Write a fresh, non-repetitive {kind_label} of {min_words}-{max_words} words "
                f"({payload['target_sentences']})."
            )
        fb_body, fb_meta = _try_generate(
            llm=llm,
            provider=provider,
            model_id=paid_fallback_model.strip(),
            system_prompt=system_prompt,
            payload=retry_payload,
        )
        if fb_body is not None:
            fb_issue = _quality_issue(str(fb_body.get("text", "")), locale, bounded_words)
            if (
                body is None
                or fb_issue is None
                or _word_distance_score(str(fb_body["text"]), locale, bounded_words)
                < _word_distance_score(str(body["text"]), locale, bounded_words)
            ):
                body, meta = fb_body, fb_meta
                used_paid_fallback = True

    if body is None:
        raise PassageGenerationError("LLM connection is not working.")

    return {
        "schema_version": "generated-passage/1",
        "style": effective_style,
        "locale": locale,
        "difficulty": difficulty,
        "target_length_words": bounded_words,
        "text": str(body["text"]).strip(),
        "meaning_en": str(body.get("meaning_en") or "").strip() or None,
        "target_features": [str(x) for x in body.get("target_features", [])][:8],
        "rationale": str(body.get("rationale") or "").strip() or None,
        "based_on_revision": based_on_revision,
        "referenced_memory_ids": referenced_memory_ids,
        "provider": meta["provider"],
        "model_id": meta["model_id"],
        "latency_ms": meta["latency_ms"],
        "usage": meta["usage"],
        "used_fallback": False,
        "used_paid_fallback": used_paid_fallback,
        "status": "succeeded",
        "llm_error": None,
    }
