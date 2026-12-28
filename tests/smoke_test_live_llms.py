from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.agents.ama import run_assessment_memory_agent
from backend.agents.fl import generate_feedback
from backend.agents.pg import generate_adaptive_passage
from backend.agents.uma import run_user_memory_agent
from backend.config import get_settings
from backend.db.database import Database, utc_now_iso
from backend.llm.adapter import MultiProviderLLMClient
from backend.memory.service import MemoryService


def main() -> int:
    settings = get_settings()
    llm = MultiProviderLLMClient(settings)

    print("=== Provider Config ===")
    print(f"OpenAI configured     : {llm.is_provider_configured('openai')}")
    print(f"OpenRouter configured : {llm.is_provider_configured('openrouter')}")
    print(f"AMA -> {settings.ama_provider} / {settings.ama_model}")
    print(f"UMA -> {settings.uma_provider} / {settings.uma_model}")
    print(f"FL  -> {settings.fl_provider} / {settings.fl_model}")
    print(f"PG  -> {settings.pg_provider} / {settings.pg_model}")
    print()

    with tempfile.TemporaryDirectory() as tmp:
        db = Database(Path(tmp) / "smoke.db")
        memory = MemoryService(db, settings)
        owner = "smoke-user"
        locale = "ko-KR"
        profile = memory.ensure_learner_and_profile(owner, locale, "beginner")
        now = utc_now_iso()

        # Seed 2 weak + 1 strong synthetic evidence units for word '만나서'
        with db.transaction() as conn:
            for i, (sid, score) in enumerate([("s1", 58.0), ("s2", 62.0), ("s3", 91.0)], 1):
                conn.execute(
                    """
                    INSERT INTO sessions (session_id, owner_id, profile_id, locale, passage_id, passage_version, reference_text, status, snapshot_version, created_at)
                    VALUES (?, ?, ?, ?, 'ko-demo-1', 1, '안녕하세요, 만나서 반갑습니다.', 'completed', 1, ?)
                    """,
                    (sid, owner, profile["profile_id"], locale, now),
                )
                conn.execute(
                    """
                    INSERT INTO assessments (
                        assessment_id, session_id, owner_id, profile_id, locale,
                        passage_id, passage_version, attempt_key, attempt_order,
                        status, provider, provider_region, capture_mode,
                        recognized_text, accuracy_score, fluency_score, completeness_score,
                        pronunciation_score, normalized_json, created_at
                    )
                    VALUES (?, ?, ?, ?, ?, 'ko-demo-1', 1, ?, 1, 'succeeded', 'azure_speech', 'centralindia', 'synthetic', '안녕하세요 만나서 반갑습니다.', ?, 95.0, 100.0, ?, '{}', ?)
                    """,
                    (f"a{i}", sid, owner, profile["profile_id"], locale, f"k{i}", score, score, now),
                )
                conn.execute(
                    """
                    INSERT INTO evidence_units (
                        evidence_id, assessment_id, owner_id, locale, unit_kind,
                        word_index, surface, normalized, accuracy_score, error_type,
                        label_source, feature_key, created_at
                    )
                    VALUES (?, ?, ?, ?, 'word', 1, '만나서', '만나서', ?, 'None', 'provider_named', 'ko-KR:word:만나서', ?)
                    """,
                    (f"ev{i}", f"a{i}", owner, locale, score, now),
                )

        # 1. AMA (OpenRouter · Nemotron 3 Ultra 550B A55B free)
        print("1) Running AMA (OpenRouter)...", flush=True)
        ama_res = run_assessment_memory_agent(
            memory=memory,
            llm=llm,
            owner_id=owner,
            locale=locale,
            provider=settings.ama_provider,
            model_id=settings.ama_model,
            expected_revision=0,
            session_id="s3",
            assessment_ids=["a3"],
        )
        print(json.dumps({
            "status": ama_res.get("status"),
            "action": ama_res.get("action"),
            "committed_revision": ama_res.get("committed_revision"),
            "trace": ama_res.get("trace"),
            "error": ama_res.get("error"),
        }, indent=2, ensure_ascii=False), flush=True)

        # Seed a feedback ID to attach UMA reply to
        cur_rev = memory.ensure_learner_and_profile(owner, locale)["memory_revision"]
        with db.transaction() as conn:
            conn.execute(
                """
                INSERT INTO feedbacks (feedback_id, session_id, owner_id, profile_id, locale, model_id, provider, mode, based_on_revision, assessment_ids_json, referenced_memory_ids_json, feedback_text, status, created_at)
                VALUES ('fb-smoke', 's3', ?, ?, ?, 'seed', 'seed', 'memory_backed', ?, '["a3"]', '[]', 'Initial feedback', 'succeeded', ?)
                """,
                (owner, profile["profile_id"], locale, cur_rev, now),
            )
            conn.execute(
                """
                INSERT INTO learner_replies (message_id, feedback_id, owner_id, profile_id, locale, client_message_id, message_text, status, received_at)
                VALUES ('msg-smoke', 'fb-smoke', ?, ?, ?, 'c1', 'Explain in Hindi from now on, and focus on fluency for the next 7 days.', 'received', ?)
                """,
                (owner, profile["profile_id"], locale, now),
            )

        # 2. UMA (OpenAI direct · GPT-5.4 Mini)
        print("\n2) Running UMA (OpenAI direct)...", flush=True)
        uma_res = run_user_memory_agent(
            memory=memory,
            llm=llm,
            owner_id=owner,
            locale=locale,
            provider=settings.uma_provider,
            model_id=settings.uma_model,
            expected_revision=cur_rev,
            message_id="msg-smoke",
            message_text="Explain in Hindi from now on, and focus on fluency for the next 7 days.",
            feedback_id="fb-smoke",
        )
        print(json.dumps({
            "status": uma_res.get("status"),
            "action": uma_res.get("action"),
            "committed_revision": uma_res.get("committed_revision"),
            "accepted_changes": uma_res.get("accepted_changes"),
            "trace": uma_res.get("trace"),
            "error": uma_res.get("error"),
        }, indent=2, ensure_ascii=False), flush=True)

        # 3. FL (OpenRouter · Gemma 4 31B free) reading committed report from AMA + UMA!
        report = memory.build_compact_report(owner, locale)
        print(f"\n3) Running FL (OpenRouter) on committed revision {report['revision']}...", flush=True)
        fl_res = generate_feedback(
            llm=llm,
            locale=locale,
            provider=settings.fl_provider,
            model_id=settings.fl_model,
            current_attempts=[{
                "assessment_id": "a3",
                "metrics": {"accuracy": 84.0, "fluency": 95.0, "completeness": 100.0, "pronunciation": 88.5},
                "coverage": {"named_phoneme": False, "syllables_key_present": True, "grapheme_labels": False},
                "words": [{"surface": "만나서", "accuracy": 91.0, "error_type": "None"}],
                "warnings": ["Provider returned unnamed phoneme slots."],
            }],
            historical_report=report,
            mode="memory_backed",
        )
        print(json.dumps({
            "status": fl_res.get("status"),
            "provider": fl_res.get("provider"),
            "model_id": fl_res.get("model_id"),
            "used_fallback": fl_res.get("used_fallback"),
            "latency_ms": fl_res.get("latency_ms"),
            "usage": fl_res.get("usage"),
            "based_on_revision": fl_res.get("based_on_revision"),
            "feedback_text": fl_res.get("feedback_text"),
            "next_suggestion": fl_res.get("next_suggestion"),
            "llm_error": fl_res.get("llm_error"),
        }, indent=2, ensure_ascii=False), flush=True)

        # 4. PG (OpenRouter · Gemma 4 26B A4B free) reading same committed report!
        print(f"\n4) Running PG (OpenRouter) on committed revision {report['revision']}...", flush=True)
        pg_res = generate_adaptive_passage(
            llm=llm,
            locale=locale,
            difficulty="beginner",
            target_length_words=14,
            provider=settings.pg_provider,
            model_id=settings.pg_model,
            historical_report=report,
        )
        print(json.dumps({
            "status": pg_res.get("status"),
            "provider": pg_res.get("provider"),
            "model_id": pg_res.get("model_id"),
            "used_fallback": pg_res.get("used_fallback"),
            "latency_ms": pg_res.get("latency_ms"),
            "usage": pg_res.get("usage"),
            "based_on_revision": pg_res.get("based_on_revision"),
            "text": pg_res.get("text"),
            "meaning_en": pg_res.get("meaning_en"),
            "target_features": pg_res.get("target_features"),
            "rationale": pg_res.get("rationale"),
            "llm_error": pg_res.get("llm_error"),
        }, indent=2, ensure_ascii=False), flush=True)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
