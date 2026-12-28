from __future__ import annotations

from typing import Any

from backend.llm.adapter import LLMError, MultiProviderLLMClient, extract_json_object

PG_SYSTEM_PROMPT = """You are PG (Passage Generator) for VoxTrace.
You are a stateless, READ-ONLY content generator — NOT a memory agent and NEVER allowed to modify memory.
Generate one natural read-aloud practice passage in the requested target locale and difficulty.
Use any recurring pronunciation weaknesses (from AMA) and active learner goals/preferences (from UMA) provided in the committed report.
Never fabricate weaknesses when the committed report has none.
Match the requested target length (approximate number of words or sentences).
Return ONLY valid JSON:
{
  "text": "passage strictly in the target language",
  "meaning_en": "short English translation (or same text if target is English)",
  "target_features": ["short description of targeted words/focus"],
  "rationale": "1 short sentence explaining how committed memory shaped this passage"
}"""

_FALLBACK_PASSAGES: dict[str, dict[str, str]] = {
    "en-US": {
        "text": "Clear communication grows through steady daily reading and thoughtful pauses between key ideas.",
        "meaning_en": "Clear communication grows through steady daily reading and thoughtful pauses between key ideas.",
    },
    "ko-KR": {
        "text": "오늘도 천천히 또박또박 문장을 읽으며 자연스러운 발음을 연습합니다.",
        "meaning_en": "Today as well, I read sentences slowly and clearly to practice natural pronunciation.",
    },
    "zh-CN": {
        "text": "每天坚持朗读短文，可以帮助我们提高发音和语调的自然度。",
        "meaning_en": "Reading short passages aloud every day helps improve pronunciation and natural tone.",
    },
    "ja-JP": {
        "text": "毎日少しずつ声に出して読むと、自然なリズムと発音が身につきます。",
        "meaning_en": "Reading aloud a little every day helps build natural rhythm and pronunciation.",
    },
    "hi-IN": {
        "text": "हर दिन धीरे और स्पष्ट रूप से पढ़ने से उच्चारण और प्रवाह दोनों बेहतर होते हैं।",
        "meaning_en": "Reading slowly and clearly every day improves both pronunciation and fluency.",
    },
}


def _fallback_passage(
    *,
    locale: str,
    difficulty: str,
    historical_report: dict[str, Any] | None,
) -> dict[str, Any]:
    base = _FALLBACK_PASSAGES.get(locale, _FALLBACK_PASSAGES["en-US"])
    features: list[str] = []
    rationale = "Default practice passage (no live LLM response available)."
    if historical_report:
        goals = historical_report.get("active_goals", [])
        if goals:
            features.extend([f"goal:{g['value']}" for g in goals[:2]])
        hyps = historical_report.get("active_hypotheses", [])
        if hyps:
            features.extend([h["feature_key"] for h in hyps[:2]])
        if features:
            rationale = f"Selected fallback ({difficulty}) noting committed memory targets: {', '.join(features)}."
    return {
        "text": base["text"],
        "meaning_en": base["meaning_en"],
        "target_features": features,
        "rationale": rationale,
    }


def generate_adaptive_passage(
    *,
    llm: MultiProviderLLMClient,
    locale: str,
    difficulty: str = "beginner",
    target_length_words: int = 18,
    topic: str | None = None,
    provider: str = "openrouter",
    model_id: str = "google/gemma-4-26b-a4b-it:free",
    historical_report: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Stateless read-only Passage Generator (PG).
    Does NOT receive MemoryService or DB write access.
    """
    bounded_words = max(6, min(int(target_length_words), 80))
    based_on_revision = historical_report["revision"] if historical_report else 0
    referenced_memory_ids = (
        historical_report.get("referenced_memory_ids", []) if historical_report else []
    )

    used_provider = "deterministic_fallback"
    actual_model = model_id
    used_fallback = True
    latency_ms = 0.0
    usage: dict[str, Any] | None = None
    llm_error: str | None = None
    body: dict[str, Any] | None = None

    if llm.is_provider_configured(provider) and model_id != "deterministic/fallback":
        payload = {
            "locale": locale,
            "difficulty": difficulty,
            "target_length_words": bounded_words,
            "topic": topic,
            "committed_memory": {
                "revision": based_on_revision,
                "active_preferences": (historical_report or {}).get("active_preferences", {}),
                "active_goals": (historical_report or {}).get("active_goals", []),
                "active_hypotheses": (historical_report or {}).get("active_hypotheses", []),
            },
        }
        resp = llm.complete_json(
            provider=provider,
            model_id=model_id,
            system_prompt=PG_SYSTEM_PROMPT,
            user_payload=payload,
            max_tokens=500,
            temperature=0.4,
            disable_reasoning=True,
        )
        actual_model = resp.model_id
        used_provider = resp.provider
        used_fallback = resp.used_fallback
        latency_ms = resp.latency_ms
        usage = resp.usage
        llm_error = resp.error
        if not resp.used_fallback:
            try:
                parsed = extract_json_object(resp.content)
                if not str(parsed.get("text", "")).strip():
                    raise LLMError("PG returned empty passage text.")
                body = parsed
            except LLMError as exc:
                used_fallback = True
                llm_error = str(exc)

    if body is None:
        body = _fallback_passage(
            locale=locale,
            difficulty=difficulty,
            historical_report=historical_report,
        )

    return {
        "schema_version": "generated-passage/1",
        "locale": locale,
        "difficulty": difficulty,
        "target_length_words": bounded_words,
        "text": str(body["text"]).strip(),
        "meaning_en": str(body.get("meaning_en") or "").strip() or None,
        "target_features": [str(x) for x in body.get("target_features", [])][:8],
        "rationale": str(body.get("rationale") or "").strip() or None,
        "based_on_revision": based_on_revision,
        "referenced_memory_ids": referenced_memory_ids,
        "provider": used_provider,
        "model_id": actual_model,
        "latency_ms": latency_ms,
        "usage": usage,
        "used_fallback": used_fallback,
        "status": "fallback" if used_fallback else "succeeded",
        "llm_error": llm_error,
    }
