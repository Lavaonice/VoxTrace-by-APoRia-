from __future__ import annotations

from typing import Any

from backend.llm.adapter import LLMError, MultiProviderLLMClient, extract_json_object
from backend.memory.retrieval import find_recurring_word_patterns
from backend.memory.service import MemoryService, RevisionConflictError, ScopeViolationError

LOOP_PROMPT = """You are AMA (Assessment Memory Agent) for VoxTrace. Investigate before deciding. Reply with ONE JSON object.
To look something up:
{"tool": "get_history" | "get_hypothesis", "feature_key": "..."}
To finish:
{"action": "upsert_candidate" | "defer" | "noop", "feature_key": "...",
 "summary": "...", "confidence": "low" | "medium" | "high",
 "support_evidence_ids": [], "refute_evidence_ids": [],
 "limitation": null, "reason": "..."}
Inspect 1-2 top candidates via get_history, then emit your final action JSON promptly. Look for counter-evidence.
Never invent phoneme names when has_named_phonemes is false. Never modify user preferences or raw scores.
Only use persisted provider-observed evidence. Transcript-derived omissions, insertions and substitutions are not proof of a pronunciation weakness."""


def run_ama_loop(
    memory: MemoryService,
    llm: MultiProviderLLMClient,
    *,
    owner_id: str,
    locale: str,
    provider: str,
    model_id: str,
    patterns: list[dict[str, Any]],
    report: dict[str, Any],
    trace: dict[str, Any],
    has_named_phonemes: bool,
    max_steps: int = 6,
) -> dict[str, Any] | None:
    """
    Bounded inspect-then-decide loop for AMA using complete_json (no native tool calling required).
    Starts with only candidate feature names & counts; model decides which history/hypothesis to inspect.
    Enforces that any upsert_candidate cites only evidence IDs actually inspected via get_history.
    """
    allowed = {p["feature_key"] for p in patterns[:5]}
    seen: dict[str, set[str]] = {}  # feature_key -> evidence IDs shown to the model
    steps: list[dict[str, Any]] = []
    trace["steps"] = []
    total_latency = 0.0
    total_prompt_tokens = 0
    total_completion_tokens = 0
    total_tokens = 0
    saw_usage = False

    for _ in range(max_steps):
        resp = llm.complete_json(
            provider=provider,
            model_id=model_id,
            system_prompt=LOOP_PROMPT,
            user_payload={
                "locale": locale,
                "has_named_phonemes": has_named_phonemes,
                "candidates": [
                    {k: p[k] for k in ("feature_key", "surface", "support_count", "refute_count")}
                    for p in patterns[:5]
                ],
                "active_goals": report.get("active_goals", []),
                "steps_so_far": steps,
            },
            max_tokens=1500,
            disable_reasoning=True,
        )
        total_latency += getattr(resp, "latency_ms", 0.0) or 0.0
        usage = getattr(resp, "usage", None)
        if isinstance(usage, dict):
            saw_usage = True
            total_prompt_tokens += int(usage.get("prompt_tokens") or 0)
            total_completion_tokens += int(usage.get("completion_tokens") or 0)
            total_tokens += int(usage.get("total_tokens") or 0)

        trace.update(
            model_id=resp.model_id,
            provider=resp.provider,
            used_fallback=resp.used_fallback,
            latency_ms=round(total_latency, 1),
        )
        if saw_usage:
            trace["usage"] = {
                "prompt_tokens": total_prompt_tokens,
                "completion_tokens": total_completion_tokens,
                "total_tokens": total_tokens,
            }
        if resp.error:
            trace["llm_error"] = resp.error
        if resp.used_fallback:
            break
        try:
            out = extract_json_object(resp.content)
        except LLMError as exc:
            trace["llm_error"] = str(exc)
            break

        tool, key = out.get("tool"), out.get("feature_key")
        if tool:
            if key not in allowed:
                result: Any = {"error": "unknown feature_key"}
            elif tool == "get_history":
                with memory.db.read() as conn:
                    rows = conn.execute(
                        "SELECT e.evidence_id, e.accuracy_score, e.error_type, e.created_at "
                        "FROM evidence_units e JOIN assessments a ON a.assessment_id=e.assessment_id "
                        "WHERE e.owner_id=? AND e.locale=? AND a.status='succeeded' "
                        "AND (e.error_type IS NULL OR e.error_type NOT IN ('Omission','Insertion')) "
                        "AND e.feature_key=? ORDER BY e.created_at DESC LIMIT 20",
                        (owner_id, locale, key),
                    ).fetchall()
                result = [dict(r) for r in rows]
                seen[key] = {r["evidence_id"] for r in result}
            elif tool == "get_hypothesis":
                result = [
                    h
                    for h in report.get("active_hypotheses", [])
                    if h.get("feature_key") == key
                ]
            else:
                result = {"error": "unknown tool"}
            steps.append({"tool": tool, "feature_key": key, "result": result})
            trace["steps"].append({"tool": tool, "feature_key": key})
            continue

        if out.get("action") == "upsert_candidate":
            support = set(out.get("support_evidence_ids") or [])
            refute = set(out.get("refute_evidence_ids") or [])
            if not support or not (support | refute) <= seen.get(key, set()):
                err_msg = "cite only IDs you inspected, with support"
                steps.append({"error": err_msg})
                trace["steps"].append({"rejected": err_msg, "feature_key": key})
                continue
        trace["steps"].append({"decision": out.get("action"), "feature_key": key})
        return out

    trace["used_fallback"] = True
    return None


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
        decision = run_ama_loop(
            memory,
            llm,
            owner_id=owner_id,
            locale=locale,
            provider=provider,
            model_id=model_id,
            patterns=patterns,
            report=report,
            trace=trace,
            has_named_phonemes=has_named_phonemes,
        )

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
