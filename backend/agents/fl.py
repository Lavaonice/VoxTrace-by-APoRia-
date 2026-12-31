from __future__ import annotations

from typing import Any

from backend.llm.adapter import LLMError, MultiProviderLLMClient, extract_json_object

FL_SYSTEM_PROMPT = """You are FL (Feedback LLM) for VoxTrace.
You are strictly READ-ONLY: you never write to memory or invent scores.
You receive the FULL normalized current session evidence plus a compact committed historical learner report (or null in no_memory mode).
Respect explanation_language and active goals if provided. Acknowledge missing phoneme labels honestly.
Read each attempt's source.config.recognition_mode and metric_sources. Continuous-mode whole-recording metrics are VoxTrace estimates: accuracy uses eligible recognized word scores; completeness is reference transcript coverage; fluency is a timing-based continuity proxy. Do not call them native Azure whole-passage scores or compare/mix them with single-shot native scores as if equivalent. Historical averages have their own historical_average_method; compare only the same scoring method.
Describe transcript_alignment_candidates as POSSIBLE omissions (delete), insertions (insert), or substitutions (replace), not confirmed spoken errors. Their unit can be "character" for Chinese/Japanese; do not call characters words. A substitution can be an ASR mismatch, not evidence of mispronunciation.
Never claim pronunciation weaknesses from words with memory_eligible=false or alignment candidates. Do not use missing scores as zero. Acknowledge that Azure may miss words. Recommend rereading/checking a suspected difference, rather than diagnosing it as fact. Cite concrete provider word observations only where available.
Return ONLY valid JSON:
{
  "feedback_text": "clear, grounded feedback for the learner",
  "limitations": ["explicit limitations"],
  "next_suggestion": "concise next practice step"
}"""


def _is_derived(attempt: dict[str, Any]) -> bool:
    return (attempt.get("source", {}).get("config", {}).get("recognition_mode") == "continuous"
            or "voxtrace_derived" in attempt.get("metric_sources", {}).values())


def _required_limitations(attempts: list[dict[str, Any]]) -> list[str]:
    limitations: list[str] = []
    if any(_is_derived(a) for a in attempts):
        limitations.append(
            "Continuous-mode whole-recording metrics are VoxTrace estimates, not native Azure scores. "
            "Accuracy covers eligible scored words, completeness is transcript reference coverage, "
            "and fluency is a timing-based continuity estimate."
        )
    if any(a.get("transcript_alignment_candidates") for a in attempts):
        limitations.append(
            "Possible omissions, insertions and substitutions come from transcript alignment; "
            "they may reflect recognition or segmentation errors and are not confirmed pronunciation weaknesses."
        )
    if any((a.get("alignment_summary") or {}).get("unit") == "character" for a in attempts):
        limitations.append("Chinese/Japanese reference coverage is character-level, not word-level.")
    if attempts and any(_is_derived(a) for a in attempts) and any(not _is_derived(a) for a in attempts):
        limitations.append("Native and estimated scores are not directly comparable.")
    return limitations


def _deterministic_feedback(
    *,
    locale: str,
    current_attempts: list[dict[str, Any]],
    historical_report: dict[str, Any] | None,
) -> dict[str, Any]:
    lines: list[str] = []
    limitations: list[str] = []

    if current_attempts:
        for derived in (False, True):
            attempts = [a for a in current_attempts if _is_derived(a) == derived]
            if not attempts:
                continue
            # Keep native and estimated metrics in separate comparisons.
            parts = []
            for key in ("pronunciation", "fluency", "completeness"):
                scores = [a["metrics"][key] for a in attempts
                          if a.get("metrics", {}).get(key) is not None]
                parts.append(f"{key}={round(sum(scores) / len(scores), 1) if scores else 'unavailable'}")
            label = "VoxTrace estimates" if derived else "Azure native scores"
            lines.append(f"Session summary ({locale}, {len(attempts)} attempt(s), {label}): mean " +
                         ", ".join(parts) + ".")
        for a in current_attempts:
            for candidate in a.get("transcript_alignment_candidates", [])[:5]:
                op = candidate.get("op")
                ref = " ".join(candidate.get("reference_tokens", []))
                rec = " ".join(candidate.get("recognized_tokens", []))
                if op == "delete":
                    lines.append(f"Possible omission: '{ref}' was not recognized; review the audio.")
                elif op == "insert":
                    lines.append(f"Possible insertion: '{rec}' appeared in the transcript; review the audio.")
                elif op == "replace":
                    lines.append(f"Possible substitution: expected '{ref}', recognized '{rec}'; this may be recognition error.")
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
        "limitations": list(dict.fromkeys(
            [str(x) for x in (body.get("limitations") or []) if isinstance(x, str)]
            + _required_limitations(current_attempts)
        )),
        "next_suggestion": body.get("next_suggestion"),
        "model_id": actual_model,
        "provider": used_provider,
        "latency_ms": latency_ms,
        "usage": usage,
        "used_fallback": used_fallback,
        "status": "fallback" if used_fallback else "succeeded",
        "llm_error": llm_error,
    }
