from __future__ import annotations

from typing import Any

from backend.llm.adapter import LLMError, MultiProviderLLMClient, extract_json_object
from backend.memory.retrieval import find_recurring_word_patterns
from backend.memory.service import MemoryService, RevisionConflictError, ScopeViolationError

AMA_SYSTEM_PROMPT = """You are AMA (Assessment Memory Agent) for VoxTrace.
You inspect normalized pronunciation evidence across sessions and propose ONLY assessment-domain hypothesis updates.
Never invent phoneme names when coverage.named_phoneme is false. Never modify user preferences or raw scores.
Return ONLY valid JSON:
{
  "action": "upsert_candidate" | "defer" | "noop",
  "feature_key": "string (required for upsert_candidate)",
  "summary": "concise learner-safe hypothesis summary",
  "confidence": "low" | "medium" | "high",
  "support_evidence_ids": ["..."],
  "refute_evidence_ids": ["..."],
  "limitation": "explicit data limitation or null",
  "reason": "short evidence-based rationale"
}"""


def _fallback_decision(
    patterns: list[dict[str, Any]],
    locale: str,
    active_goals: list[dict[str, Any]],
    has_named_phonemes: bool,
) -> dict[str, Any]:
    if not patterns:
        return {
            "action": "defer",
            "reason": "No recurring weak word pattern with >= 2 supporting observations yet; awaiting more comparable evidence.",
        }

    top = patterns[0]
    confidence = "medium" if (top["distinct_sessions"] >= 2 and top["support_count"] >= 3 and top["refute_count"] == 0) else "low"
    limitation = (
        None
        if has_named_phonemes
        else "Provider did not return named phoneme labels for this locale; pattern is word-level only."
    )
    goal_note = ""
    if active_goals:
        goal_keys = ", ".join(str(g["value"]) for g in active_goals[:2])
        goal_note = f" Prioritized while considering active learner goal(s): {goal_keys}."

    return {
        "action": "upsert_candidate",
        "feature_key": top["feature_key"],
        "summary": f"Recurring lower accuracy on word '{top['surface']}' ({top['support_count']} weak vs {top['refute_count']} strong observations across {top['distinct_sessions']} session(s)).",
        "confidence": confidence,
        "support_evidence_ids": top["support_evidence_ids"][:8],
        "refute_evidence_ids": top["refute_evidence_ids"][:8],
        "limitation": limitation,
        "reason": f"Mean accuracy {top['mean_accuracy']} across {top['total_count']} observations.{goal_note}",
    }


def run_assessment_memory_agent(
    *,
    memory: MemoryService,
    llm: MultiProviderLLMClient,
    owner_id: str,
    locale: str,
    provider: str = "openrouter",
    model_id: str,
    expected_revision: int,
    session_id: str,
    assessment_ids: list[str],
) -> dict[str, Any]:
    """
    Bounded AMA execution:
    1. Read shared compact report (including active UMA user goals — bidirectional sharing).
    2. Retrieve recurring word patterns with BOTH supporting and refuting evidence IDs.
    3. Choose upsert_candidate / defer / noop (via configured provider/model, else explicit fallback).
    4. Validate and commit through MemoryService with optimistic revision CAS.
    """
    report = memory.build_compact_report(owner_id, locale)
    patterns = find_recurring_word_patterns(
        memory.db,
        owner_id=owner_id,
        locale=locale,
        min_observations=2,
    )
    has_named_phonemes = locale in ("en-US", "zh-CN")

    trace: dict[str, Any] = {
        "role": "AMA",
        "model_id": model_id,
        "provider": "deterministic_fallback",
        "used_fallback": True,
        "latency_ms": 0.0,
        "usage": None,
        "read_revision": report["revision"],
        "read_user_goal_ids": [g["fact_id"] for g in report.get("active_goals", [])],
        "patterns_examined": len(patterns),
        "session_id": session_id,
        "assessment_ids": assessment_ids,
    }

    decision: dict[str, Any] | None = None
    if llm.is_provider_configured(provider) and model_id != "deterministic/fallback" and patterns:
        payload = {
            "locale": locale,
            "has_named_phonemes": has_named_phonemes,
            "active_user_goals": report.get("active_goals", []),
            "existing_hypotheses": report.get("active_hypotheses", []),
            "candidate_patterns": patterns[:5],
        }
        llm_resp = llm.complete_json(
            provider=provider,
            model_id=model_id,
            system_prompt=AMA_SYSTEM_PROMPT,
            user_payload=payload,
            max_tokens=700,
        )
        trace["model_id"] = llm_resp.model_id
        trace["provider"] = llm_resp.provider
        trace["used_fallback"] = llm_resp.used_fallback
        trace["latency_ms"] = llm_resp.latency_ms
        trace["usage"] = llm_resp.usage
        if llm_resp.error:
            trace["llm_error"] = llm_resp.error
        if not llm_resp.used_fallback:
            try:
                decision = extract_json_object(llm_resp.content)
            except LLMError as exc:
                trace["used_fallback"] = True
                trace["llm_error"] = str(exc)

    if decision is None:
        decision = _fallback_decision(
            patterns,
            locale,
            report.get("active_goals", []),
            has_named_phonemes,
        )

    action = decision.get("action", "noop")
    if action in ("noop", "defer"):
        return {
            "status": "noop",
            "action": action,
            "previous_revision": expected_revision,
            "committed_revision": expected_revision,
            "reason": decision.get("reason", "No memory update warranted."),
            "trace": trace,
        }

    if action == "upsert_candidate":
        try:
            commit = memory.apply_assessment_hypothesis(
                owner_id=owner_id,
                locale=locale,
                expected_revision=expected_revision,
                feature_key=str(decision["feature_key"]),
                summary=str(decision["summary"]),
                confidence=str(decision.get("confidence", "low")),
                support_evidence_ids=list(decision.get("support_evidence_ids", [])),
                refute_evidence_ids=list(decision.get("refute_evidence_ids", [])),
                reason=str(decision.get("reason", "Evidence-backed candidate pattern.")),
                limitation=decision.get("limitation"),
                status="candidate",
                actor_role="AMA",
                model_id=trace["model_id"],
            )
            return {
                **commit,
                "hypothesis_status": commit.get("status"),
                "status": "succeeded",
                "action": "upsert_candidate",
                "trace": trace,
            }
        except RevisionConflictError as exc:
            return {
                "status": "canceled",
                "action": "conflict",
                "error": str(exc),
                "trace": trace,
            }
        except (ScopeViolationError, KeyError, ValueError) as exc:
            return {
                "status": "failed",
                "action": "validation_error",
                "error": str(exc),
                "trace": trace,
            }

    return {
        "status": "noop",
        "action": "invalid_action_ignored",
        "previous_revision": expected_revision,
        "committed_revision": expected_revision,
        "reason": f"Ignored unsupported action {action!r}.",
        "trace": trace,
    }
