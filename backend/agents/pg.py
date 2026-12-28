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


class PassageGenerationError(RuntimeError):
    """Raised when live passage generation fails across primary and fallback LLMs."""


def _try_generate(
    *,
    llm: MultiProviderLLMClient,
    provider: str,
    model_id: str,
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
        system_prompt=PG_SYSTEM_PROMPT,
        user_payload=payload,
        max_tokens=500,
        temperature=0.4,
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


def generate_adaptive_passage(
    *,
    llm: MultiProviderLLMClient,
    locale: str,
    difficulty: str = "beginner",
    target_length_words: int = 18,
    topic: str | None = None,
    provider: str = "openrouter",
    model_id: str = "nvidia/nemotron-3.5-lightning:free",
    paid_fallback_model: str | None = None,
    historical_report: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Stateless read-only Passage Generator (PG).
    Does NOT receive MemoryService or DB write access.
    Tries the primary model first, retries once with the paid fallback model if configured,
    and raises PassageGenerationError if no live LLM response succeeds (no hardcoded fallback).
    """
    bounded_words = max(6, min(int(target_length_words), 80))
    based_on_revision = historical_report["revision"] if historical_report else 0
    referenced_memory_ids = (
        historical_report.get("referenced_memory_ids", []) if historical_report else []
    )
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

    body, meta = _try_generate(
        llm=llm, provider=provider, model_id=model_id, payload=payload
    )
    used_paid_fallback = False

    if (
        body is None
        and paid_fallback_model
        and paid_fallback_model.strip()
        and paid_fallback_model.strip() != model_id
    ):
        body, meta = _try_generate(
            llm=llm,
            provider=provider,
            model_id=paid_fallback_model.strip(),
            payload=payload,
        )
        used_paid_fallback = body is not None

    if body is None:
        raise PassageGenerationError(
            "LLM connection is not working."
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
        "provider": meta["provider"],
        "model_id": meta["model_id"],
        "latency_ms": meta["latency_ms"],
        "usage": meta["usage"],
        "used_fallback": False,
        "used_paid_fallback": used_paid_fallback,
        "status": "succeeded",
        "llm_error": None,
    }
