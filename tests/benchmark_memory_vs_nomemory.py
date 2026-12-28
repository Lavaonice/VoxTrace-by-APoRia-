"""
Live benchmark: FL memory_backed vs no_memory feedback comparison.

Uses an isolated temporary SQLite database (never modifies backend/voxtrace.db)
and calls the real configured FL model (OpenRouter) twice per scenario on the
exact same current assessment: once with committed learner memory and once
with mode='no_memory'.

Writes:
  - docs/benchmarks/memory_vs_nomemory.json
  - docs/benchmarks/memory_vs_nomemory.md
"""
from __future__ import annotations

import json
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.agents.fl import generate_feedback
from backend.config import DEFAULT_FL_MODEL, DEFAULT_FL_PROVIDER, Settings
from backend.db.database import Database
from backend.llm.adapter import MultiProviderLLMClient
from backend.memory.service import MemoryService


def _make_attempt(locale: str, display_text: str, words: list[dict[str, Any]], scores: dict[str, float]) -> dict[str, Any]:
    return {
        "assessment_id": f"bench-att-{locale}",
        "schema_version": "assessment/1",
        "locale": locale,
        "status": "succeeded",
        "recognized_text": display_text,
        "duration_ms": 3400.0,
        "metrics": {
            "accuracy": scores["accuracy"],
            "fluency": scores["fluency"],
            "completeness": scores["completeness"],
            "pronunciation": scores["pronunciation"],
            "prosody": None,
        },
        "quality": {"snr_db": 31.2, "asr_confidence": 0.96, "status": "ok"},
        "coverage": {
            "named_phoneme": locale == "en-US",
            "syllables_key_present": locale == "en-US",
            "named_syllable": locale == "en-US",
            "grapheme_labels": False,
        },
        "words": words,
        "transcript_alignment_candidates": [],
        "warnings": [] if locale == "en-US" else [f"Named phoneme labels are not provided for {locale}."],
    }


def _check_hindi_script(text: str) -> bool:
    return any("\u0900" <= ch <= "\u097f" for ch in text)


SCENARIOS: list[dict[str, Any]] = [
    {
        "id": "en_integrity_hindi_goal",
        "locale": "en-US",
        "owner_id": "bench-en",
        "explanation_language": "hi",
        "goal_key": "practice_focus",
        "goal_value": "fluency",
        "hyp_feature_key": "en-US:word:integrity",
        "hyp_summary": "Recurring low accuracy on 'integrity' across 3 prior sessions (avg 62%).",
        "weak_word_marker": "integrity",
        "goal_marker": "fluenc",
        "attempt": _make_attempt(
            "en-US",
            "Clear communication builds integrity and lasting trust.",
            [
                {"index": 0, "surface": "Clear", "normalized": "clear", "accuracy": 95.0, "error_type": "None", "phonemes": []},
                {"index": 1, "surface": "communication", "normalized": "communication", "accuracy": 88.0, "error_type": "None", "phonemes": []},
                {"index": 2, "surface": "builds", "normalized": "builds", "accuracy": 91.0, "error_type": "None", "phonemes": []},
                {"index": 3, "surface": "integrity", "normalized": "integrity", "accuracy": 61.0, "error_type": "Mispronunciation", "phonemes": []},
                {"index": 4, "surface": "and", "normalized": "and", "accuracy": 96.0, "error_type": "None", "phonemes": []},
                {"index": 5, "surface": "lasting", "normalized": "lasting", "accuracy": 90.0, "error_type": "None", "phonemes": []},
                {"index": 6, "surface": "trust", "normalized": "trust", "accuracy": 92.0, "error_type": "None", "phonemes": []},
            ],
            {"accuracy": 87.6, "fluency": 82.0, "completeness": 100.0, "pronunciation": 85.4},
        ),
    },
    {
        "id": "ko_mannaseo_pacing_goal",
        "locale": "ko-KR",
        "owner_id": "bench-ko",
        "explanation_language": "en",
        "goal_key": "practice_focus",
        "goal_value": "pacing",
        "hyp_feature_key": "ko-KR:word:만나서",
        "hyp_summary": "Recurring difficulty on '만나서' across 2 prior sessions (avg 60%).",
        "weak_word_marker": "만나서",
        "goal_marker": "pac",
        "attempt": _make_attempt(
            "ko-KR",
            "안녕하세요 만나서 반갑습니다.",
            [
                {"index": 0, "surface": "안녕하세요", "normalized": "안녕하세요", "accuracy": 94.0, "error_type": "None", "phonemes": []},
                {"index": 1, "surface": "만나서", "normalized": "만나서", "accuracy": 64.0, "error_type": "Mispronunciation", "phonemes": []},
                {"index": 2, "surface": "반갑습니다", "normalized": "반갑습니다", "accuracy": 91.0, "error_type": "None", "phonemes": []},
            ],
            {"accuracy": 83.0, "fluency": 78.0, "completeness": 100.0, "pronunciation": 81.2},
        ),
    },
    {
        "id": "hi_ucharan_pronunciation_goal",
        "locale": "hi-IN",
        "owner_id": "bench-hi",
        "explanation_language": "en",
        "goal_key": "practice_focus",
        "goal_value": "pronunciation",
        "hyp_feature_key": "hi-IN:word:उच्चारण",
        "hyp_summary": "Recurring low accuracy on 'उच्चारण' across 2 prior sessions (avg 58%).",
        "weak_word_marker": "उच्चारण",
        "goal_marker": "pronunc",
        "attempt": _make_attempt(
            "hi-IN",
            "स्पष्ट उच्चारण अभ्यास से बेहतर होता है।",
            [
                {"index": 0, "surface": "स्पष्ट", "normalized": "स्पष्ट", "accuracy": 89.0, "error_type": "None", "phonemes": []},
                {"index": 1, "surface": "उच्चारण", "normalized": "उच्चारण", "accuracy": 59.0, "error_type": "Mispronunciation", "phonemes": []},
                {"index": 2, "surface": "अभ्यास", "normalized": "अभ्यास", "accuracy": 88.0, "error_type": "None", "phonemes": []},
                {"index": 3, "surface": "से", "normalized": "से", "accuracy": 95.0, "error_type": "None", "phonemes": []},
                {"index": 4, "surface": "बेहतर", "normalized": "बेहतर", "accuracy": 92.0, "error_type": "None", "phonemes": []},
                {"index": 5, "surface": "होता", "normalized": "होता", "accuracy": 94.0, "error_type": "None", "phonemes": []},
                {"index": 6, "surface": "है", "normalized": "है", "accuracy": 96.0, "error_type": "None", "phonemes": []},
            ],
            {"accuracy": 87.6, "fluency": 84.0, "completeness": 100.0, "pronunciation": 86.1},
        ),
    },
]


def _seed_memory(memory: MemoryService, sc: dict[str, Any]) -> dict[str, Any]:
    owner_id = sc["owner_id"]
    locale = sc["locale"]
    memory.ensure_learner_and_profile(owner_id, locale)
    commit1 = memory.apply_user_fact_changes(
        owner_id=owner_id,
        locale=locale,
        expected_revision=0,
        changes=[
            {
                "op": "upsert",
                "fact_type": "preference",
                "key": "explanation_language",
                "scope": "profile",
                "value": sc["explanation_language"],
                "duration_kind": "durable",
            },
            {
                "op": "upsert",
                "fact_type": "goal",
                "key": sc["goal_key"],
                "scope": "profile",
                "value": sc["goal_value"],
                "duration_kind": "relative",
                "duration_days": 7,
            },
        ],
        source_message_id=f"bench-msg-{sc['id']}",
        actor_role="UMA",
        model_id="bench-seed",
    )
    memory.apply_assessment_hypothesis(
        owner_id=owner_id,
        locale=locale,
        expected_revision=commit1["committed_revision"],
        feature_key=sc["hyp_feature_key"],
        summary=sc["hyp_summary"],
        confidence="medium",
        support_evidence_ids=[],
        refute_evidence_ids=[],
        reason="Seeded recurring weakness for paired FL benchmark.",
        limitation="Synthetic benchmark setup.",
        status="candidate",
        actor_role="AMA",
        model_id="bench-seed",
    )
    return memory.build_compact_report(owner_id, locale)


def main() -> None:
    tmp = tempfile.TemporaryDirectory()
    db_path = Path(tmp.name) / "bench_fl.db"
    settings = Settings(
        db_path=db_path,
        fl_provider=DEFAULT_FL_PROVIDER,
        fl_model=DEFAULT_FL_MODEL,
    )
    db = Database(db_path)
    memory = MemoryService(db, settings)
    llm = MultiProviderLLMClient(settings)

    results: list[dict[str, Any]] = []
    for sc in SCENARIOS:
        report = _seed_memory(memory, sc)
        print(f"Running scenario: {sc['id']} ({sc['locale']}) ...")
        for mode in ("memory_backed", "no_memory"):
            fb = generate_feedback(
                llm=llm,
                locale=sc["locale"],
                provider=DEFAULT_FL_PROVIDER,
                model_id=DEFAULT_FL_MODEL,
                current_attempts=[sc["attempt"]],
                historical_report=report,
                mode=mode,
            )
            txt = fb["feedback_text"]
            low = txt.lower()
            honors_lang = (
                _check_hindi_script(txt)
                if sc["explanation_language"] == "hi"
                else (not _check_hindi_script(txt))
            )
            usage = fb.get("usage") or {}
            row = {
                "scenario": sc["id"],
                "locale": sc["locale"],
                "mode": mode,
                "model_id": fb["model_id"],
                "used_fallback": fb["used_fallback"],
                "based_on_revision": fb["based_on_revision"],
                "referenced_memory_count": len(fb["referenced_memory_ids"]),
                "honors_explanation_language": honors_lang,
                "mentions_weak_word": sc["weak_word_marker"].lower() in low,
                "mentions_active_goal": sc["goal_marker"] in low,
                "mentions_history": any(
                    kw in low
                    for kw in ("prior", "previous", "recurring", "earlier", "sessions", "पिछले", "बार-बार")
                ),
                "prompt_tokens": usage.get("prompt_tokens"),
                "completion_tokens": usage.get("completion_tokens"),
                "total_tokens": usage.get("total_tokens"),
                "cost": usage.get("cost"),
                "latency_ms": fb.get("latency_ms"),
                "feedback_excerpt": txt[:260].replace("\n", " "),
            }
            results.append(row)
            print(
                f"  [{mode}] fallback={row['used_fallback']} refs={row['referenced_memory_count']} "
                f"lang_ok={row['honors_explanation_language']} goal={row['mentions_active_goal']} "
                f"hist={row['mentions_history']} tokens={row['total_tokens']} latency={row['latency_ms']}ms"
            )

    out_dir = ROOT_DIR / "docs" / "benchmarks"
    out_dir.mkdir(parents=True, exist_ok=True)
    generated_at = datetime.now(timezone.utc).isoformat()
    payload = {
        "generated_at": generated_at,
        "provider": DEFAULT_FL_PROVIDER,
        "model_id": DEFAULT_FL_MODEL,
        "note": "Paired live FL benchmark using seeded synthetic assessment inputs (not human learner validation).",
        "results": results,
    }
    (out_dir / "memory_vs_nomemory.json").write_text(
        json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    md_lines = [
        "# Memory-Backed vs. Memory-Free Feedback Benchmark",
        "",
        f"Generated: `{generated_at}` | Provider: `{DEFAULT_FL_PROVIDER}` | Model: `{DEFAULT_FL_MODEL}`",
        "",
        "> **Disclosure:** Uses paired seeded synthetic assessment payloads (isolated temp SQLite DB) to isolate the effect of committed learner memory on live Feedback Layer (`FL`) outputs. Not human learner validation.",
        "",
        "| Scenario | Locale | Mode | Fallback | Refs | Honors Lang | Mentions Goal | Mentions History | Tokens | Latency (ms) | Cost |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for r in results:
        md_lines.append(
            f"| `{r['scenario']}` | `{r['locale']}` | `{r['mode']}` | "
            f"{'yes' if r['used_fallback'] else 'no'} | {r['referenced_memory_count']} | "
            f"{'yes' if r['honors_explanation_language'] else 'no'} | "
            f"{'yes' if r['mentions_active_goal'] else 'no'} | "
            f"{'yes' if r['mentions_history'] else 'no'} | "
            f"{r['total_tokens'] if r['total_tokens'] is not None else '—'} | "
            f"{r['latency_ms']} | {r['cost'] if r['cost'] is not None else '—'} |"
        )

    md_lines.extend(["", "## Sample Outputs", ""])
    for sc in SCENARIOS:
        md_lines.append(f"### `{sc['id']}` (`{sc['locale']}`)")
        for r in results:
            if r["scenario"] == sc["id"]:
                md_lines.append(f"- **`{r['mode']}`**: {r['feedback_excerpt']}")
        md_lines.append("")

    (out_dir / "memory_vs_nomemory.md").write_text("\n".join(md_lines), encoding="utf-8")
    tmp.cleanup()
    print("\nSaved docs/benchmarks/memory_vs_nomemory.json and docs/benchmarks/memory_vs_nomemory.md")


if __name__ == "__main__":
    main()
