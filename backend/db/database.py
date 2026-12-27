from __future__ import annotations

import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS learners (
    owner_id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    account_status TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS model_configs (
    owner_id TEXT PRIMARY KEY REFERENCES learners(owner_id) ON DELETE CASCADE,
    ama_provider TEXT NOT NULL DEFAULT 'openrouter',
    ama_model TEXT NOT NULL,
    uma_provider TEXT NOT NULL DEFAULT 'openai',
    uma_model TEXT NOT NULL,
    fl_provider TEXT NOT NULL DEFAULT 'openrouter',
    fl_model TEXT NOT NULL,
    pg_provider TEXT NOT NULL DEFAULT 'openrouter',
    pg_model TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS consent_events (
    consent_id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    purpose TEXT NOT NULL,
    granted INTEGER NOT NULL CHECK (granted IN (0, 1)),
    consent_version TEXT NOT NULL DEFAULT 'v1',
    effective_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS language_profiles (
    profile_id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'beginner',
    memory_revision INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(owner_id, locale)
);

CREATE TABLE IF NOT EXISTS generated_passages (
    passage_id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES language_profiles(profile_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    text TEXT NOT NULL,
    meaning_en TEXT,
    target_features_json TEXT NOT NULL DEFAULT '[]',
    based_on_revision INTEGER NOT NULL,
    referenced_memory_ids_json TEXT NOT NULL DEFAULT '[]',
    provider TEXT NOT NULL,
    model_id TEXT NOT NULL,
    used_fallback INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gen_passages_owner ON generated_passages(owner_id, locale, created_at DESC);

CREATE TABLE IF NOT EXISTS sessions (
    session_id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES language_profiles(profile_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    passage_id TEXT NOT NULL,
    passage_version INTEGER NOT NULL,
    reference_text TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    snapshot_version INTEGER NOT NULL DEFAULT 0,
    frozen_assessment_ids_json TEXT,
    created_at TEXT NOT NULL,
    completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_owner_locale ON sessions(owner_id, locale, created_at DESC);

CREATE TABLE IF NOT EXISTS assessments (
    assessment_id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES language_profiles(profile_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    passage_id TEXT NOT NULL,
    passage_version INTEGER NOT NULL,
    attempt_key TEXT NOT NULL,
    attempt_order INTEGER NOT NULL,
    status TEXT NOT NULL,
    provider TEXT NOT NULL,
    provider_region TEXT NOT NULL,
    capture_mode TEXT NOT NULL DEFAULT 'live_audio',
    recognized_text TEXT,
    accuracy_score REAL,
    fluency_score REAL,
    completeness_score REAL,
    pronunciation_score REAL,
    prosody_score REAL,
    snr_db REAL,
    asr_confidence REAL,
    duration_ms REAL,
    normalized_json TEXT NOT NULL,
    raw_snapshot_json TEXT,
    created_at TEXT NOT NULL,
    UNIQUE(owner_id, session_id, attempt_key)
);
CREATE INDEX IF NOT EXISTS idx_assessments_profile ON assessments(owner_id, locale, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_assessments_session ON assessments(session_id, attempt_order ASC);

CREATE TABLE IF NOT EXISTS evidence_units (
    evidence_id TEXT PRIMARY KEY,
    assessment_id TEXT NOT NULL REFERENCES assessments(assessment_id) ON DELETE CASCADE,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    unit_kind TEXT NOT NULL,
    word_index INTEGER NOT NULL,
    surface TEXT NOT NULL,
    normalized TEXT NOT NULL,
    accuracy_score REAL,
    error_type TEXT,
    offset_ms REAL,
    duration_ms REAL,
    label_source TEXT NOT NULL,
    feature_key TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_evidence_feature ON evidence_units(owner_id, locale, feature_key);
CREATE INDEX IF NOT EXISTS idx_evidence_assessment ON evidence_units(assessment_id);

CREATE TABLE IF NOT EXISTS user_facts (
    fact_id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES language_profiles(profile_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    scope TEXT NOT NULL DEFAULT 'profile',
    fact_type TEXT NOT NULL,
    canonical_key TEXT NOT NULL,
    value_json TEXT NOT NULL,
    source_kind TEXT NOT NULL,
    source_message_id TEXT,
    valid_from TEXT NOT NULL,
    expires_at TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    revision INTEGER NOT NULL,
    supersedes_fact_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_facts_owner_locale ON user_facts(owner_id, locale, status);
CREATE INDEX IF NOT EXISTS idx_facts_key ON user_facts(owner_id, locale, canonical_key, status);

CREATE TABLE IF NOT EXISTS hypotheses (
    hypothesis_id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES language_profiles(profile_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    feature_key TEXT NOT NULL,
    summary TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'candidate',
    confidence TEXT NOT NULL DEFAULT 'low',
    disputed INTEGER NOT NULL DEFAULT 0,
    dispute_reason TEXT,
    support_evidence_ids_json TEXT NOT NULL DEFAULT '[]',
    refute_evidence_ids_json TEXT NOT NULL DEFAULT '[]',
    reason TEXT NOT NULL,
    limitation TEXT,
    revision INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(owner_id, locale, feature_key)
);
CREATE INDEX IF NOT EXISTS idx_hypotheses_owner_locale ON hypotheses(owner_id, locale, status);

CREATE TABLE IF NOT EXISTS shared_reports (
    profile_id TEXT NOT NULL REFERENCES language_profiles(profile_id) ON DELETE CASCADE,
    revision INTEGER NOT NULL,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    report_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY(profile_id, revision)
);

CREATE TABLE IF NOT EXISTS feedbacks (
    feedback_id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES language_profiles(profile_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    model_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'memory_backed',
    based_on_revision INTEGER NOT NULL,
    assessment_ids_json TEXT NOT NULL,
    referenced_memory_ids_json TEXT NOT NULL,
    feedback_text TEXT NOT NULL,
    limitations_json TEXT NOT NULL DEFAULT '[]',
    next_suggestion TEXT,
    status TEXT NOT NULL DEFAULT 'succeeded',
    invalidated INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feedbacks_owner ON feedbacks(owner_id, session_id, created_at DESC);

CREATE TABLE IF NOT EXISTS learner_replies (
    message_id TEXT PRIMARY KEY,
    feedback_id TEXT NOT NULL REFERENCES feedbacks(feedback_id) ON DELETE CASCADE,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES language_profiles(profile_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    client_message_id TEXT NOT NULL,
    message_text TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'received',
    received_at TEXT NOT NULL,
    UNIQUE(owner_id, feedback_id, client_message_id)
);

CREATE TABLE IF NOT EXISTS memory_events (
    event_id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES language_profiles(profile_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    revision INTEGER NOT NULL,
    action TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    model_id TEXT,
    target_id TEXT,
    evidence_refs_json TEXT NOT NULL DEFAULT '[]',
    detail_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_profile ON memory_events(owner_id, locale, revision DESC);

CREATE TABLE IF NOT EXISTS deleted_tombstones (
    tombstone_id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES language_profiles(profile_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    item_kind TEXT NOT NULL,
    item_id TEXT NOT NULL,
    source_message_id TEXT,
    canonical_key TEXT,
    feature_key TEXT,
    deleted_at_revision INTEGER NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tombstones_owner ON deleted_tombstones(owner_id, locale);

CREATE TABLE IF NOT EXISTS agent_jobs (
    job_id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES learners(owner_id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES language_profiles(profile_id) ON DELETE CASCADE,
    locale TEXT NOT NULL,
    role TEXT NOT NULL,
    session_id TEXT,
    feedback_id TEXT,
    message_id TEXT,
    model_id TEXT NOT NULL,
    expected_revision INTEGER NOT NULL,
    committed_revision INTEGER,
    status TEXT NOT NULL DEFAULT 'queued',
    idempotency_key TEXT NOT NULL,
    result_json TEXT,
    error_message TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(owner_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_jobs_owner ON agent_jobs(owner_id, created_at DESC);
"""


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Database:
    """Thread-safe SQLite connection wrapper with WAL mode and foreign keys."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self.init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=15.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA journal_mode = WAL;")
        return conn

    def _migrate_model_configs(self, conn: sqlite3.Connection) -> None:
        cols = {
            r["name"] for r in conn.execute("PRAGMA table_info(model_configs)").fetchall()
        }
        migrations = [
            ("ama_provider", "TEXT NOT NULL DEFAULT 'openrouter'"),
            ("uma_provider", "TEXT NOT NULL DEFAULT 'openai'"),
            ("fl_provider", "TEXT NOT NULL DEFAULT 'openrouter'"),
            ("pg_provider", "TEXT NOT NULL DEFAULT 'openrouter'"),
            ("pg_model", "TEXT NOT NULL DEFAULT 'google/gemma-4-26b-a4b-it:free'"),
        ]
        for col, ddl in migrations:
            if col not in cols:
                conn.execute(f"ALTER TABLE model_configs ADD COLUMN {col} {ddl};")

    def init_schema(self) -> None:
        with self._lock:
            conn = self._connect()
            try:
                conn.executescript(SCHEMA_SQL)
                self._migrate_model_configs(conn)
                conn.commit()
            finally:
                conn.close()

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Connection]:
        """Execute an atomic IMMEDIATE transaction serialized on this DB instance."""
        with self._lock:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                yield conn
                conn.commit()
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    @contextmanager
    def read(self) -> Iterator[sqlite3.Connection]:
        conn = self._connect()
        try:
            yield conn
        finally:
            conn.close()
