from __future__ import annotations

from typing import Any

from backend.llm.adapter import LLMError, MultiProviderLLMClient, extract_json_object

FL_SYSTEM_PROMPT = """You are FL (Feedback LLM) for VoxTrace.
You are strictly READ-ONLY: you never write to memory or invent scores.
You receive the FULL normalized current session evidence plus a compact committed historical learner report (or null in no_memory mode).
Respect explanation_language and active goals if provided. Acknowledge missing phoneme labels honestly.
Return ONLY valid JSON:
{
  "feedback_text": "clear, grounded feedback for the learner",
  "limitations": ["explicit limitations"],
  "next_suggestion": "concise next practice step"
}"""


def _deterministic_feedback(
    *,
    locale: str,
    current_attempts: list[dict[str, Any]],
    historical_report: dict[str, Any] | None,
) -> dict[str, Any]:
    lines: list[str] = []
    limitations: list[str] = []

    if current_attempts:
        pron_scores = [
            a["metrics"]["pronunciation"]
            for a in current_attempts
            if a.get("metrics", {}).get("pronunciation") is not None
        ]
        flu_scores = [
            a["metrics"]["fluency"]
            for a in current_attempts
            if a.get("metrics", {}).get("fluency") is not None
        ]
        avg_pron = round(sum(pron_scores) / len(pron_scores), 1) if pron_scores else None
        avg_flu = round(sum(flu_scores) / len(flu_scores), 1) if flu_scores else None
        lines.append(
            f"Session summary ({locale}, {len(current_attempts)} attempt(s)): "
            f"mean Pronunciation={avg_pron}, mean Fluency={avg_flu}."
        )
        if any(not a.get("coverage", {}).get("named_phoneme") for a in current_attempts):
            limitations.append(
                "Provider did not return named phoneme labels for one or more attempts; feedback stays word-level."
            )
        if any(a.get("transcript_alignment_candidates") for a in current_attempts):
            limitations.append(
                "Transcript alignment detected word differences separately from Azure ErrorType flags."
            )
    else:
        lines.append(f"No completed assessment attempts were found for this {locale} session.")

    next_suggestion = "Repeat the passage at a steady pace and compare word-level accuracy."

    if historical_report is not None:
        exp_lang = historical_report.get("explanation_language")
        if exp_lang:
            lines.append(f"Using saved explanation language preference: '{exp_lang}'.")
        goals = historical_report.get("active_goals", [])
        if goals:
            goal_list = ", ".join(str(g["value"]) for g in goals)
            lines.append(f"Active learner goal(s): {goal_list}.")
            next_suggestion = f"Practice a matched exercise targeting your active goal: {goal_list}."
        hyps = historical_report.get("active_hypotheses", [])
        if hyps:
            top = hyps[0]
            dispute_note = " (disputed by learner)" if top.get("disputed") else ""
            lines.append(
                f"Historical pattern{dispute_note}: {top['summary']}"
            )
            if top.get("limitation"):
                limitations.append(top["limitation"])
    else:
        lines.append("Generated without historical memory (no_memory comparison mode).")

    return {
        "feedback_text": " ".join(lines),
        "limitations": list(dict.fromkeys(limitations)),
        "next_suggestion": next_suggestion,
    }


def generate_feedback(
    *,
    llm: MultiProviderLLMClient,
    locale: str,
    provider: str = "openrouter",
    model_id: str,
    current_attempts: list[dict[str, Any]],
    historical_report: dict[str, Any] | None,
    mode: str = "memory_backed",
) -> dict[str, Any]:
    """
    Strictly read-only Feedback LLM role.
    Has NO access to MemoryService write methods or database connections.
    """
    effective_report = None if mode == "no_memory" else historical_report
    assessment_ids = [a["assessment_id"] for a in current_attempts]
    referenced_memory_ids = (
        effective_report.get("referenced_memory_ids", []) if effective_report else []
    )
    based_on_revision = effective_report["revision"] if effective_report else 0

    used_provider = "deterministic_fallback"
    used_fallback = True
    actual_model = model_id
    latency_ms = 0.0
    usage: dict[str, Any] | None = None
    llm_error: str | None = None
    body: dict[str, Any] | None = None

    if llm.is_provider_configured(provider) and model_id != "deterministic/fallback":
        payload = {
            "schema_version": "feedback-context/1",
            "locale": locale,
            "mode": mode,
            "coverage_mode": "full_normalized_session",
            "attempt_count": len(current_attempts),
            "current_session_attempts": current_attempts,
            "historical_report": effective_report,
        }
        resp = llm.complete_json(
            provider=provider,
            model_id=model_id,
            system_prompt=FL_SYSTEM_PROMPT,
            user_payload=payload,
            max_tokens=900,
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
                body = extract_json_object(resp.content)
            except LLMError as exc:
                used_fallback = True
                llm_error = str(exc)

    if body is None:
        body = _deterministic_feedback(
            locale=locale,
            current_attempts=current_attempts,
            historical_report=effective_report,
        )

    return {
        "schema_version": "feedback/1",
        "mode": mode,
        "coverage_mode": "full_normalized_session",
        "attempt_count": len(current_attempts),
        "based_on_revision": based_on_revision,
        "assessment_ids": assessment_ids,
        "referenced_memory_ids": referenced_memory_ids,
        "feedback_text": str(body.get("feedback_text", "")),
        "limitations": list(body.get("limitations", [])),
        "next_suggestion": body.get("next_suggestion"),
        "model_id": actual_model,
        "provider": used_provider,
        "latency_ms": latency_ms,
        "usage": usage,
        "used_fallback": used_fallback,
        "status": "fallback" if used_fallback else "succeeded",
        "llm_error": llm_error,
    }
