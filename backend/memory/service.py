from __future__ import annotations

import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from backend.config import Settings
from backend.db.database import Database, utc_now_iso
from backend.memory.retrieval import retrieve_evidence


class MemoryError(RuntimeError):
    pass


class NotFoundError(MemoryError):
    pass


class RevisionConflictError(MemoryError):
    def __init__(self, expected: int, current: int, message: str | None = None) -> None:
        self.expected = expected
        self.current = current
        super().__init__(
            message
            or f"Memory revision conflict: expected {expected}, current is {current}."
        )


class ScopeViolationError(MemoryError):
    pass


def _parse_iso(ts: str | None) -> datetime | None:
    if not ts:
        return None
    dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


def _is_expired(expires_at: str | None, now: datetime) -> bool:
    exp = _parse_iso(expires_at)
    return exp is not None and exp <= now


SINGLE_VALUED_PREFERENCE_KEYS = frozenset(
    {
        "explanation_language",
        "feedback_tone",
        "difficulty_preference",
        "target_dialect",
    }
)


class MemoryService:
    """
    Deterministic sole writer for shared learner memory.

    Enforces:
    - strict (owner_id, locale) authorization scope
    - optimistic revision compare-and-set (CAS)
    - domain separation (provider evidence vs AMA hypotheses vs UMA user facts)
    - expiry evaluation with controllable clock (`as_of`)
    - real deletion with tombstones, report cache invalidation, and stale-job fencing
    """

    def __init__(self, db: Database, settings: Settings) -> None:
        self.db = db
        self.settings = settings

    def ensure_learner_and_profile(
        self, owner_id: str, locale: str, level: str = "beginner"
    ) -> dict[str, Any]:
        now = utc_now_iso()
        with self.db.transaction() as conn:
            conn.execute(
                """
                INSERT OR IGNORE INTO learners (owner_id, created_at, timezone, account_status)
                VALUES (?, ?, 'UTC', 'active')
                """,
                (owner_id, now),
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO model_configs (
                    owner_id, ama_provider, ama_model, uma_provider, uma_model,
                    fl_provider, fl_model, pg_provider, pg_model, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    owner_id,
                    self.settings.ama_provider,
                    self.settings.ama_model,
                    self.settings.uma_provider,
                    self.settings.uma_model,
                    self.settings.fl_provider,
                    self.settings.fl_model,
                    self.settings.pg_provider,
                    self.settings.pg_model,
                    now,
                ),
            )
            row = conn.execute(
                "SELECT * FROM language_profiles WHERE owner_id = ? AND locale = ?",
                (owner_id, locale),
            ).fetchone()
            if row is None:
                profile_id = _new_id("prof")
                conn.execute(
                    """
                    INSERT INTO language_profiles
                        (profile_id, owner_id, locale, level, memory_revision, created_at, updated_at)
                    VALUES (?, ?, ?, ?, 0, ?, ?)
                    """,
                    (profile_id, owner_id, locale, level, now, now),
                )
                row = conn.execute(
                    "SELECT * FROM language_profiles WHERE profile_id = ?",
                    (profile_id,),
                ).fetchone()
            return dict(row)

    def get_model_config(self, owner_id: str) -> dict[str, Any]:
        now = utc_now_iso()
        with self.db.transaction() as conn:
            conn.execute(
                """
                INSERT OR IGNORE INTO learners (owner_id, created_at, timezone, account_status)
                VALUES (?, ?, 'UTC', 'active')
                """,
                (owner_id, now),
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO model_configs (
                    owner_id, ama_provider, ama_model, uma_provider, uma_model,
                    fl_provider, fl_model, pg_provider, pg_model, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    owner_id,
                    self.settings.ama_provider,
                    self.settings.ama_model,
                    self.settings.uma_provider,
                    self.settings.uma_model,
                    self.settings.fl_provider,
                    self.settings.fl_model,
                    self.settings.pg_provider,
                    self.settings.pg_model,
                    now,
                ),
            )
            row = conn.execute(
                "SELECT * FROM model_configs WHERE owner_id = ?", (owner_id,)
            ).fetchone()
            out = dict(row)
            out["provider_allowlist"] = {
                k: list(v) for k, v in self.settings.provider_allowlist.items()
            }
            return out

    def update_model_config(
        self,
        owner_id: str,
        *,
        ama_provider: str | None = None,
        ama_model: str | None = None,
        uma_provider: str | None = None,
        uma_model: str | None = None,
        fl_provider: str | None = None,
        fl_model: str | None = None,
        pg_provider: str | None = None,
        pg_model: str | None = None,
    ) -> dict[str, Any]:
        current = self.get_model_config(owner_id)
        allowlist = self.settings.provider_allowlist

        resolved: dict[str, str] = {}
        for role, p_in, m_in in (
            ("ama", ama_provider, ama_model),
            ("uma", uma_provider, uma_model),
            ("fl", fl_provider, fl_model),
            ("pg", pg_provider, pg_model),
        ):
            p = (p_in if p_in is not None else current[f"{role}_provider"]).strip().lower()
            m = (m_in if m_in is not None else current[f"{role}_model"]).strip()
            if p not in allowlist:
                raise ValueError(
                    f"Provider {p!r} for {role} is not allowed. Choose from: {sorted(allowlist.keys())}"
                )
            if m not in allowlist[p]:
                raise ValueError(
                    f"Model {m!r} is not in allowlist for provider {p!r}: {allowlist[p]}"
                )
            resolved[f"{role}_provider"] = p
            resolved[f"{role}_model"] = m

        now = utc_now_iso()
        with self.db.transaction() as conn:
            conn.execute(
                """
                UPDATE model_configs
                SET ama_provider = ?, ama_model = ?,
                    uma_provider = ?, uma_model = ?,
                    fl_provider = ?, fl_model = ?,
                    pg_provider = ?, pg_model = ?,
                    updated_at = ?
                WHERE owner_id = ?
                """,
                (
                    resolved["ama_provider"],
                    resolved["ama_model"],
                    resolved["uma_provider"],
                    resolved["uma_model"],
                    resolved["fl_provider"],
                    resolved["fl_model"],
                    resolved["pg_provider"],
                    resolved["pg_model"],
                    now,
                    owner_id,
                ),
            )
            row = conn.execute(
                "SELECT * FROM model_configs WHERE owner_id = ?", (owner_id,)
            ).fetchone()
            out = dict(row)
            out["provider_allowlist"] = {
                k: list(v) for k, v in self.settings.provider_allowlist.items()
            }
            return out

    def record_consent(
        self, owner_id: str, *, purpose: str, granted: bool, consent_version: str = "v1"
    ) -> dict[str, Any]:
        now = utc_now_iso()
        consent_id = _new_id("consent")
        with self.db.transaction() as conn:
            conn.execute(
                """
                INSERT OR IGNORE INTO learners (owner_id, created_at, timezone, account_status)
                VALUES (?, ?, 'UTC', 'active')
                """,
                (owner_id, now),
            )
            conn.execute(
                """
                INSERT INTO consent_events
                    (consent_id, owner_id, purpose, granted, consent_version, effective_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (consent_id, owner_id, purpose, 1 if granted else 0, consent_version, now),
            )
            # If user withdraws processing consent, cancel queued/processing jobs.
            if not granted and purpose in ("memory_processing", "service_processing"):
                conn.execute(
                    """
                    UPDATE agent_jobs
                    SET status = 'canceled', error_message = 'Consent withdrawn', updated_at = ?
                    WHERE owner_id = ? AND status IN ('queued', 'processing')
                    """,
                    (now, owner_id),
                )
        return {
            "consent_id": consent_id,
            "owner_id": owner_id,
            "purpose": purpose,
            "granted": granted,
            "consent_version": consent_version,
            "effective_at": now,
        }

    def get_memory_snapshot(
        self,
        owner_id: str,
        locale: str,
        *,
        include_expired: bool = False,
        include_superseded: bool = False,
        as_of: datetime | None = None,
    ) -> dict[str, Any]:
        now = as_of.astimezone(timezone.utc) if as_of else datetime.now(timezone.utc)
        profile = self.ensure_learner_and_profile(owner_id, locale)
        with self.db.read() as conn:
            fact_rows = conn.execute(
                """
                SELECT * FROM user_facts
                WHERE owner_id = ? AND locale = ?
                ORDER BY revision DESC, created_at DESC
                """,
                (owner_id, locale),
            ).fetchall()
            hyp_rows = conn.execute(
                """
                SELECT * FROM hypotheses
                WHERE owner_id = ? AND locale = ?
                ORDER BY revision DESC, updated_at DESC
                """,
                (owner_id, locale),
            ).fetchall()
            event_rows = conn.execute(
                """
                SELECT * FROM memory_events
                WHERE owner_id = ? AND locale = ?
                ORDER BY revision DESC, created_at DESC
                LIMIT 30
                """,
                (owner_id, locale),
            ).fetchall()
            recent_assessments = conn.execute(
                """
                SELECT assessment_id, session_id, passage_id, status,
                       accuracy_score, fluency_score, completeness_score,
                       pronunciation_score, asr_confidence, created_at,
                       CASE WHEN json_extract(normalized_json, '$.source.config.recognition_mode') = 'continuous'
                            THEN 'voxtrace_derived' ELSE 'azure_speech' END AS score_method
                FROM assessments
                WHERE owner_id = ? AND locale = ? AND status = 'succeeded'
                ORDER BY created_at DESC
                LIMIT 10
                """,
                (owner_id, locale),
            ).fetchall()

        facts: list[dict[str, Any]] = []
        for r in fact_rows:
            item = dict(r)
            item["value"] = json.loads(item.pop("value_json"))
            expired = _is_expired(item.get("expires_at"), now)
            effective_status = "expired" if (item["status"] == "active" and expired) else item["status"]
            item["effective_status"] = effective_status
            if effective_status == "expired" and not include_expired:
                continue
            if effective_status == "superseded" and not include_superseded:
                continue
            facts.append(item)

        hypotheses: list[dict[str, Any]] = []
        for r in hyp_rows:
            h = dict(r)
            h["disputed"] = bool(h["disputed"])
            h["support_evidence_ids"] = json.loads(h.pop("support_evidence_ids_json"))
            h["refute_evidence_ids"] = json.loads(h.pop("refute_evidence_ids_json"))
            hypotheses.append(h)

        events: list[dict[str, Any]] = []
        for r in event_rows:
            e = dict(r)
            e["evidence_refs"] = json.loads(e.pop("evidence_refs_json"))
            e["detail"] = json.loads(e.pop("detail_json"))
            events.append(e)

        return {
            "owner_id": owner_id,
            "locale": locale,
            "profile_id": profile["profile_id"],
            "revision": profile["memory_revision"],
            "as_of": now.isoformat(),
            "facts": facts,
            "hypotheses": hypotheses,
            "recent_assessments": [dict(a) for a in recent_assessments],
            "events": events,
        }

    def build_compact_report(
        self,
        owner_id: str,
        locale: str,
        *,
        as_of: datetime | None = None,
    ) -> dict[str, Any]:
        """
        Build a compact, model-neutral historical report strictly from live
        active non-expired facts, hypotheses, and recent assessment metrics.
        """
        snap = self.get_memory_snapshot(
            owner_id,
            locale,
            include_expired=False,
            include_superseded=False,
            as_of=as_of,
        )
        active_facts = [f for f in snap["facts"] if f["effective_status"] == "active"]
        active_hypotheses = [
            h for h in snap["hypotheses"] if h["status"] != "invalidated"
        ]
        recent = snap["recent_assessments"]

        # Native utterance scores and continuous whole-recording estimates use
        # different methods. Preserve the legacy averages key using only the
        # newest method; explicitly expose the method and separate cohorts.
        latest_method = recent[0]["score_method"] if recent else None
        averages_by_method: dict[str, dict[str, Any]] = {}
        for method in ("azure_speech", "voxtrace_derived"):
            readings = [r for r in recent if r["score_method"] == method]
            if not readings:
                continue
            method_metrics: dict[str, float | None] = {}
            for col in ("accuracy_score", "fluency_score", "completeness_score", "pronunciation_score"):
                vals = [r[col] for r in readings if r.get(col) is not None]
                method_metrics[col.replace("_score", "")] = round(sum(vals) / len(vals), 1) if vals else None
            averages_by_method[method] = {"count": len(readings), "metrics": method_metrics}
        avg_metrics = (averages_by_method[latest_method]["metrics"] if latest_method else
                       {k: None for k in ("accuracy", "fluency", "completeness", "pronunciation")})

        # Extract active explanation language if explicitly set.
        explanation_language = None
        active_goals: list[dict[str, Any]] = []
        active_preferences: dict[str, Any] = {}
        for f in active_facts:
            if f["fact_type"] == "preference":
                active_preferences[f["canonical_key"]] = f["value"]
                if f["canonical_key"] == "explanation_language":
                    explanation_language = f["value"]
            elif f["fact_type"] == "goal":
                active_goals.append(
                    {
                        "fact_id": f["fact_id"],
                        "key": f["canonical_key"],
                        "value": f["value"],
                        "expires_at": f["expires_at"],
                        "source_message_id": f["source_message_id"],
                    }
                )

        report = {
            "schema_version": "shared-report/1",
            "owner_id": owner_id,
            "locale": locale,
            "revision": snap["revision"],
            "generated_at": snap["as_of"],
            "explanation_language": explanation_language,
            "active_preferences": active_preferences,
            "active_goals": active_goals,
            "active_facts": [
                {
                    "fact_id": f["fact_id"],
                    "fact_type": f["fact_type"],
                    "key": f["canonical_key"],
                    "value": f["value"],
                    "scope": f["scope"],
                    "source_kind": f["source_kind"],
                    "source_message_id": f["source_message_id"],
                    "expires_at": f["expires_at"],
                }
                for f in active_facts
            ],
            "active_hypotheses": [
                {
                    "hypothesis_id": h["hypothesis_id"],
                    "feature_key": h["feature_key"],
                    "summary": h["summary"],
                    "status": h["status"],
                    "confidence": h["confidence"],
                    "disputed": h["disputed"],
                    "dispute_reason": h["dispute_reason"],
                    "support_evidence_ids": h["support_evidence_ids"],
                    "refute_evidence_ids": h["refute_evidence_ids"],
                    "limitation": h["limitation"],
                }
                for h in active_hypotheses
            ],
            "historical_assessment_count": len(recent),
            "historical_averages": avg_metrics,
            "historical_average_method": latest_method,
            "historical_averages_by_method": averages_by_method,
            "referenced_memory_ids": [f["fact_id"] for f in active_facts]
            + [h["hypothesis_id"] for h in active_hypotheses],
        }

        # Cache report snapshot keyed by (profile_id, revision)
        with self.db.transaction() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO shared_reports
                    (profile_id, revision, owner_id, locale, report_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    snap["profile_id"],
                    snap["revision"],
                    owner_id,
                    locale,
                    json.dumps(report, ensure_ascii=False),
                    utc_now_iso(),
                ),
            )
        return report

    def apply_user_fact_changes(
        self,
        *,
        owner_id: str,
        locale: str,
        expected_revision: int,
        changes: list[dict[str, Any]],
        source_message_id: str | None = None,
        source_kind: str = "user_statement",
        actor_role: str = "UMA",
        model_id: str | None = None,
        as_of: datetime | None = None,
    ) -> dict[str, Any]:
        """
        Atomically apply validated user-statement-domain changes (UMA or direct user UI).
        Enforces optimistic revision CAS and tombstone fencing against deleted message replay.
        """
        now_dt = as_of.astimezone(timezone.utc) if as_of else datetime.now(timezone.utc)
        now = now_dt.isoformat()
        profile = self.ensure_learner_and_profile(owner_id, locale)

        with self.db.transaction() as conn:
            row = conn.execute(
                "SELECT memory_revision FROM language_profiles WHERE profile_id = ?",
                (profile["profile_id"],),
            ).fetchone()
            current_rev = int(row["memory_revision"])
            if current_rev != expected_revision:
                raise RevisionConflictError(expected_revision, current_rev)

            # Fence stale replay of deleted source messages.
            if source_message_id:
                tomb = conn.execute(
                    """
                    SELECT 1 FROM deleted_tombstones
                    WHERE owner_id = ? AND locale = ? AND source_message_id = ?
                    LIMIT 1
                    """,
                    (owner_id, locale, source_message_id),
                ).fetchone()
                if tomb is not None:
                    raise RevisionConflictError(
                        expected_revision,
                        current_rev,
                        "Source message references a deleted memory and cannot be replayed.",
                    )

            new_rev = current_rev + 1
            accepted: list[dict[str, Any]] = []

            for ch in changes:
                op = ch.get("op", "upsert")
                fact_type = ch["fact_type"]
                key = str(ch["key"]).strip()
                scope = ch.get("scope", "profile")
                value = ch.get("value")
                duration_kind = ch.get("duration_kind", "durable")
                duration_days = ch.get("duration_days")

                expires_at = ch.get("expires_at")
                if expires_at is None and duration_kind == "relative" and duration_days:
                    expires_at = (
                        now_dt + timedelta(days=int(duration_days))
                    ).isoformat()

                if op == "upsert":
                    supersedes_id = None
                    # Supersede prior active single-valued preference or matching key+type
                    if (
                        key in SINGLE_VALUED_PREFERENCE_KEYS
                        or fact_type == "preference"
                    ):
                        prev_rows = conn.execute(
                            """
                            SELECT fact_id FROM user_facts
                            WHERE owner_id = ? AND locale = ? AND canonical_key = ?
                              AND fact_type = ? AND status = 'active'
                            """,
                            (owner_id, locale, key, fact_type),
                        ).fetchall()
                        for pr in prev_rows:
                            supersedes_id = pr["fact_id"]
                            conn.execute(
                                """
                                UPDATE user_facts
                                SET status = 'superseded', updated_at = ?
                                WHERE fact_id = ?
                                """,
                                (now, pr["fact_id"]),
                            )
                    elif fact_type == "goal":
                        # Same goal key replaces its prior active entry
                        prev_rows = conn.execute(
                            """
                            SELECT fact_id FROM user_facts
                            WHERE owner_id = ? AND locale = ? AND canonical_key = ?
                              AND fact_type = 'goal' AND status = 'active'
                            """,
                            (owner_id, locale, key),
                        ).fetchall()
                        for pr in prev_rows:
                            supersedes_id = pr["fact_id"]
                            conn.execute(
                                """
                                UPDATE user_facts
                                SET status = 'superseded', updated_at = ?
                                WHERE fact_id = ?
                                """,
                                (now, pr["fact_id"]),
                            )

                    fact_id = _new_id("fact")
                    conn.execute(
                        """
                        INSERT INTO user_facts (
                            fact_id, owner_id, profile_id, locale, scope, fact_type,
                            canonical_key, value_json, source_kind, source_message_id,
                            valid_from, expires_at, status, revision, supersedes_fact_id,
                            created_at, updated_at
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
                        """,
                        (
                            fact_id,
                            owner_id,
                            profile["profile_id"],
                            locale,
                            scope,
                            fact_type,
                            key,
                            json.dumps(value, ensure_ascii=False),
                            source_kind,
                            source_message_id,
                            now,
                            expires_at,
                            new_rev,
                            supersedes_id,
                            now,
                            now,
                        ),
                    )
                    conn.execute(
                        """
                        INSERT INTO memory_events (
                            event_id, owner_id, profile_id, locale, revision, action,
                            actor_role, model_id, target_id, evidence_refs_json, detail_json, created_at
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            _new_id("evt"),
                            owner_id,
                            profile["profile_id"],
                            locale,
                            new_rev,
                            "upsert_fact",
                            actor_role,
                            model_id,
                            fact_id,
                            json.dumps([source_message_id] if source_message_id else []),
                            json.dumps(
                                {
                                    "key": key,
                                    "fact_type": fact_type,
                                    "value": value,
                                    "supersedes": supersedes_id,
                                    "expires_at": expires_at,
                                },
                                ensure_ascii=False,
                            ),
                            now,
                        ),
                    )
                    accepted.append(
                        {
                            "fact_id": fact_id,
                            "type": fact_type,
                            "key": key,
                            "value": value,
                            "scope": scope,
                            "status": "active",
                            "expires_at": expires_at,
                            "supersedes_fact_id": supersedes_id,
                            "source_message_id": source_message_id,
                        }
                    )
                else:
                    raise ValueError(f"Unsupported user fact op: {op!r}")

            conn.execute(
                """
                UPDATE language_profiles
                SET memory_revision = ?, updated_at = ?
                WHERE profile_id = ?
                """,
                (new_rev, now, profile["profile_id"]),
            )
            # Invalidate older cached reports.
            conn.execute(
                "DELETE FROM shared_reports WHERE profile_id = ? AND revision < ?",
                (profile["profile_id"], new_rev),
            )

        return {
            "previous_revision": current_rev,
            "committed_revision": new_rev,
            "accepted_changes": accepted,
        }

    def apply_assessment_hypothesis(
        self,
        *,
        owner_id: str,
        locale: str,
        expected_revision: int,
        feature_key: str,
        summary: str,
        confidence: str,
        support_evidence_ids: list[str],
        refute_evidence_ids: list[str],
        reason: str,
        limitation: str | None = None,
        status: str = "candidate",
        actor_role: str = "AMA",
        model_id: str | None = None,
    ) -> dict[str, Any]:
        """
        Atomically commit an AMA assessment-domain hypothesis update.
        Cannot overwrite user preferences or provider scores.
        Verifies all referenced evidence IDs belong to (owner_id, locale).
        """
        if status not in ("candidate", "invalidated"):
            raise ValueError(f"Invalid P0 hypothesis status: {status!r}")
        if confidence not in ("low", "medium", "high"):
            raise ValueError(f"Invalid confidence: {confidence!r}")

        now = utc_now_iso()
        profile = self.ensure_learner_and_profile(owner_id, locale)
        all_refs = list(dict.fromkeys(support_evidence_ids + refute_evidence_ids))

        with self.db.transaction() as conn:
            row = conn.execute(
                "SELECT memory_revision FROM language_profiles WHERE profile_id = ?",
                (profile["profile_id"],),
            ).fetchone()
            current_rev = int(row["memory_revision"])
            if current_rev != expected_revision:
                raise RevisionConflictError(expected_revision, current_rev)

            # Check tombstone fencing:
            # 1) Never let a stale job from before deletion recreate the hypothesis.
            # 2) Never recreate a deleted hypothesis at a later revision using only pre-deletion evidence.
            tomb = conn.execute(
                """
                SELECT deleted_at_revision, created_at FROM deleted_tombstones
                WHERE owner_id = ? AND locale = ? AND item_kind = 'hypothesis'
                  AND feature_key = ?
                ORDER BY deleted_at_revision DESC, created_at DESC
                LIMIT 1
                """,
                (owner_id, locale, feature_key),
            ).fetchone()
            if tomb is not None and int(tomb["deleted_at_revision"]) > expected_revision:
                raise RevisionConflictError(
                    expected_revision,
                    current_rev,
                    "Hypothesis was deleted after this job started and cannot be recreated.",
                )

            # Verify every referenced evidence ID belongs to this owner+locale.
            evidence_created_at: dict[str, str] = {}
            if all_refs:
                placeholders = ",".join("?" for _ in all_refs)
                valid_rows = conn.execute(
                    f"""
                    SELECT evidence_id, created_at FROM evidence_units
                    WHERE owner_id = ? AND locale = ? AND evidence_id IN ({placeholders})
                    """,
                    [owner_id, locale, *all_refs],
                ).fetchall()
                evidence_created_at = {r["evidence_id"]: r["created_at"] for r in valid_rows}
                missing = [eid for eid in all_refs if eid not in evidence_created_at]
                if missing:
                    raise ScopeViolationError(
                        f"Referenced evidence IDs not found in authorized scope: {missing}"
                    )

            if tomb is not None:
                deleted_at = datetime.fromisoformat(tomb["created_at"].replace("Z", "+00:00"))
                if deleted_at.tzinfo is None:
                    deleted_at = deleted_at.replace(tzinfo=timezone.utc)
                has_new_support = False
                for eid in support_evidence_ids:
                    ev_dt = datetime.fromisoformat(evidence_created_at[eid].replace("Z", "+00:00"))
                    if ev_dt.tzinfo is None:
                        ev_dt = ev_dt.replace(tzinfo=timezone.utc)
                    if ev_dt > deleted_at:
                        has_new_support = True
                        break
                if not has_new_support:
                    raise RevisionConflictError(
                        expected_revision,
                        current_rev,
                        "Hypothesis was deleted and cannot be recreated from pre-deletion evidence.",
                    )

            new_rev = current_rev + 1
            existing = conn.execute(
                """
                SELECT hypothesis_id, disputed, dispute_reason
                FROM hypotheses
                WHERE owner_id = ? AND locale = ? AND feature_key = ?
                """,
                (owner_id, locale, feature_key),
            ).fetchone()

            if existing:
                hyp_id = existing["hypothesis_id"]
                conn.execute(
                    """
                    UPDATE hypotheses
                    SET summary = ?, status = ?, confidence = ?,
                        support_evidence_ids_json = ?, refute_evidence_ids_json = ?,
                        reason = ?, limitation = ?, revision = ?, updated_at = ?
                    WHERE hypothesis_id = ?
                    """,
                    (
                        summary,
                        status,
                        confidence,
                        json.dumps(support_evidence_ids),
                        json.dumps(refute_evidence_ids),
                        reason,
                        limitation,
                        new_rev,
                        now,
                        hyp_id,
                    ),
                )
            else:
                hyp_id = _new_id("hyp")
                conn.execute(
                    """
                    INSERT INTO hypotheses (
                        hypothesis_id, owner_id, profile_id, locale, feature_key,
                        summary, status, confidence, disputed, dispute_reason,
                        support_evidence_ids_json, refute_evidence_ids_json,
                        reason, limitation, revision, created_at, updated_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        hyp_id,
                        owner_id,
                        profile["profile_id"],
                        locale,
                        feature_key,
                        summary,
                        status,
                        confidence,
                        json.dumps(support_evidence_ids),
                        json.dumps(refute_evidence_ids),
                        reason,
                        limitation,
                        new_rev,
                        now,
                        now,
                    ),
                )

            conn.execute(
                """
                INSERT INTO memory_events (
                    event_id, owner_id, profile_id, locale, revision, action,
                    actor_role, model_id, target_id, evidence_refs_json, detail_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    _new_id("evt"),
                    owner_id,
                    profile["profile_id"],
                    locale,
                    new_rev,
                    "upsert_hypothesis",
                    actor_role,
                    model_id,
                    hyp_id,
                    json.dumps(all_refs),
                    json.dumps(
                        {
                            "feature_key": feature_key,
                            "summary": summary,
                            "confidence": confidence,
                            "status": status,
                        },
                        ensure_ascii=False,
                    ),
                    now,
                ),
            )
            conn.execute(
                "UPDATE language_profiles SET memory_revision = ?, updated_at = ? WHERE profile_id = ?",
                (new_rev, now, profile["profile_id"]),
            )
            conn.execute(
                "DELETE FROM shared_reports WHERE profile_id = ? AND revision < ?",
                (profile["profile_id"], new_rev),
            )

        return {
            "previous_revision": current_rev,
            "committed_revision": new_rev,
            "hypothesis_id": hyp_id,
            "feature_key": feature_key,
            "status": status,
            "confidence": confidence,
        }

    def record_dispute(
        self,
        *,
        owner_id: str,
        locale: str,
        expected_revision: int,
        hypothesis_id: str,
        reason: str,
        source_message_id: str | None = None,
        actor_role: str = "UMA",
        model_id: str | None = None,
    ) -> dict[str, Any]:
        """Attach a learner dispute to an existing hypothesis without modifying raw provider scores."""
        now = utc_now_iso()
        profile = self.ensure_learner_and_profile(owner_id, locale)
        with self.db.transaction() as conn:
            row = conn.execute(
                "SELECT memory_revision FROM language_profiles WHERE profile_id = ?",
                (profile["profile_id"],),
            ).fetchone()
            current_rev = int(row["memory_revision"])
            if current_rev != expected_revision:
                raise RevisionConflictError(expected_revision, current_rev)

            hyp = conn.execute(
                """
                SELECT * FROM hypotheses
                WHERE hypothesis_id = ? AND owner_id = ? AND locale = ?
                """,
                (hypothesis_id, owner_id, locale),
            ).fetchone()
            if hyp is None:
                raise NotFoundError(f"Hypothesis {hypothesis_id!r} not found in scope.")

            new_rev = current_rev + 1
            conn.execute(
                """
                UPDATE hypotheses
                SET disputed = 1, dispute_reason = ?, revision = ?, updated_at = ?
                WHERE hypothesis_id = ?
                """,
                (reason, new_rev, now, hypothesis_id),
            )
            conn.execute(
                """
                INSERT INTO memory_events (
                    event_id, owner_id, profile_id, locale, revision, action,
                    actor_role, model_id, target_id, evidence_refs_json, detail_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, 'dispute_hypothesis', ?, ?, ?, ?, ?, ?)
                """,
                (
                    _new_id("evt"),
                    owner_id,
                    profile["profile_id"],
                    locale,
                    new_rev,
                    actor_role,
                    model_id,
                    hypothesis_id,
                    json.dumps([source_message_id] if source_message_id else []),
                    json.dumps({"reason": reason}, ensure_ascii=False),
                    now,
                ),
            )
            conn.execute(
                "UPDATE language_profiles SET memory_revision = ?, updated_at = ? WHERE profile_id = ?",
                (new_rev, now, profile["profile_id"]),
            )
            conn.execute(
                "DELETE FROM shared_reports WHERE profile_id = ? AND revision < ?",
                (profile["profile_id"], new_rev),
            )

        return {
            "previous_revision": current_rev,
            "committed_revision": new_rev,
            "hypothesis_id": hypothesis_id,
            "disputed": True,
            "dispute_reason": reason,
        }

    def edit_memory_item(
        self,
        *,
        owner_id: str,
        locale: str,
        item_id: str,
        expected_revision: int,
        value: Any = None,
        status: str | None = None,
        reason: str | None = None,
    ) -> dict[str, Any]:
        """Direct authorized user correction (works independently of LLM availability)."""
        now = utc_now_iso()
        profile = self.ensure_learner_and_profile(owner_id, locale)
        with self.db.transaction() as conn:
            row = conn.execute(
                "SELECT memory_revision FROM language_profiles WHERE profile_id = ?",
                (profile["profile_id"],),
            ).fetchone()
            current_rev = int(row["memory_revision"])
            if current_rev != expected_revision:
                raise RevisionConflictError(expected_revision, current_rev)

            fact = conn.execute(
                "SELECT * FROM user_facts WHERE fact_id = ? AND owner_id = ? AND locale = ?",
                (item_id, owner_id, locale),
            ).fetchone()
            if fact:
                new_rev = current_rev + 1
                new_val = fact["value_json"] if value is None else json.dumps(value, ensure_ascii=False)
                new_status = fact["status"] if status is None else status
                conn.execute(
                    """
                    UPDATE user_facts
                    SET value_json = ?, status = ?, revision = ?, updated_at = ?
                    WHERE fact_id = ?
                    """,
                    (new_val, new_status, new_rev, now, item_id),
                )
                item_kind = "fact"
            else:
                hyp = conn.execute(
                    "SELECT * FROM hypotheses WHERE hypothesis_id = ? AND owner_id = ? AND locale = ?",
                    (item_id, owner_id, locale),
                ).fetchone()
                if not hyp:
                    raise NotFoundError(f"Memory item {item_id!r} not found.")
                new_rev = current_rev + 1
                new_status = hyp["status"] if status is None else status
                if new_status not in ("candidate", "invalidated"):
                    raise ValueError("Hypothesis status must be 'candidate' or 'invalidated'.")
                conn.execute(
                    """
                    UPDATE hypotheses
                    SET status = ?, disputed = 1, dispute_reason = ?, revision = ?, updated_at = ?
                    WHERE hypothesis_id = ?
                    """,
                    (new_status, reason or hyp["dispute_reason"], new_rev, now, item_id),
                )
                item_kind = "hypothesis"

            conn.execute(
                """
                INSERT INTO memory_events (
                    event_id, owner_id, profile_id, locale, revision, action,
                    actor_role, model_id, target_id, evidence_refs_json, detail_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, 'user_edit', 'USER', NULL, ?, '[]', ?, ?)
                """,
                (
                    _new_id("evt"),
                    owner_id,
                    profile["profile_id"],
                    locale,
                    new_rev,
                    item_id,
                    json.dumps({"kind": item_kind, "reason": reason}, ensure_ascii=False),
                    now,
                ),
            )
            conn.execute(
                "UPDATE language_profiles SET memory_revision = ?, updated_at = ? WHERE profile_id = ?",
                (new_rev, now, profile["profile_id"]),
            )
            conn.execute(
                "DELETE FROM shared_reports WHERE profile_id = ?",
                (profile["profile_id"],),
            )

        return {
            "item_id": item_id,
            "kind": item_kind,
            "previous_revision": current_rev,
            "committed_revision": new_rev,
        }

    def delete_memory_item(
        self,
        *,
        owner_id: str,
        locale: str,
        item_id: str,
        expected_revision: int | None = None,
    ) -> dict[str, Any]:
        """
        Actual deletion (not just hiding):
        - Removes row content from user_facts or hypotheses
        - Writes minimal tombstone to fence stale/replayed jobs
        - Clears cached shared_reports
        - Marks feedback artifacts referencing item_id as invalidated
        - Cancels queued/processing jobs targeting older revision
        """
        now = utc_now_iso()
        profile = self.ensure_learner_and_profile(owner_id, locale)
        with self.db.transaction() as conn:
            row = conn.execute(
                "SELECT memory_revision FROM language_profiles WHERE profile_id = ?",
                (profile["profile_id"],),
            ).fetchone()
            current_rev = int(row["memory_revision"])
            if expected_revision is not None and current_rev != expected_revision:
                raise RevisionConflictError(expected_revision, current_rev)

            fact = conn.execute(
                "SELECT * FROM user_facts WHERE fact_id = ? AND owner_id = ? AND locale = ?",
                (item_id, owner_id, locale),
            ).fetchone()
            hyp = None
            if fact:
                item_kind = "fact"
                source_msg_id = fact["source_message_id"]
                canonical_key = fact["canonical_key"]
                feature_key = None
                conn.execute("DELETE FROM user_facts WHERE fact_id = ?", (item_id,))
            else:
                hyp = conn.execute(
                    "SELECT * FROM hypotheses WHERE hypothesis_id = ? AND owner_id = ? AND locale = ?",
                    (item_id, owner_id, locale),
                ).fetchone()
                if not hyp:
                    raise NotFoundError(f"Memory item {item_id!r} not found.")
                item_kind = "hypothesis"
                source_msg_id = None
                canonical_key = None
                feature_key = hyp["feature_key"]
                conn.execute("DELETE FROM hypotheses WHERE hypothesis_id = ?", (item_id,))

            new_rev = current_rev + 1
            conn.execute(
                """
                INSERT INTO deleted_tombstones (
                    tombstone_id, owner_id, profile_id, locale, item_kind, item_id,
                    source_message_id, canonical_key, feature_key, deleted_at_revision, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    _new_id("tomb"),
                    owner_id,
                    profile["profile_id"],
                    locale,
                    item_kind,
                    item_id,
                    source_msg_id,
                    canonical_key,
                    feature_key,
                    new_rev,
                    now,
                ),
            )
            # Clear cached reports.
            conn.execute(
                "DELETE FROM shared_reports WHERE profile_id = ?",
                (profile["profile_id"],),
            )
            # Invalidate any feedback artifacts that cited the deleted item.
            fb_rows = conn.execute(
                "SELECT feedback_id, referenced_memory_ids_json FROM feedbacks WHERE owner_id = ? AND locale = ?",
                (owner_id, locale),
            ).fetchall()
            invalidated_feedback_ids: list[str] = []
            for fb in fb_rows:
                refs = json.loads(fb["referenced_memory_ids_json"])
                if item_id in refs:
                    conn.execute(
                        "UPDATE feedbacks SET invalidated = 1 WHERE feedback_id = ?",
                        (fb["feedback_id"],),
                    )
                    invalidated_feedback_ids.append(fb["feedback_id"])
            # Cancel stale pending jobs based on older revisions.
            canceled_cursor = conn.execute(
                """
                UPDATE agent_jobs
                SET status = 'canceled',
                    error_message = 'Fenced by user deletion',
                    updated_at = ?
                WHERE owner_id = ? AND locale = ?
                  AND status IN ('queued', 'processing')
                  AND expected_revision <= ?
                """,
                (now, owner_id, locale, current_rev),
            )
            # Scrub matching text references in previous non-content audit detail.
            conn.execute(
                """
                DELETE FROM memory_events
                WHERE owner_id = ? AND locale = ? AND target_id = ?
                """,
                (owner_id, locale, item_id),
            )
            conn.execute(
                """
                INSERT INTO memory_events (
                    event_id, owner_id, profile_id, locale, revision, action,
                    actor_role, model_id, target_id, evidence_refs_json, detail_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, 'user_delete', 'USER', NULL, NULL, '[]', ?, ?)
                """,
                (
                    _new_id("evt"),
                    owner_id,
                    profile["profile_id"],
                    locale,
                    new_rev,
                    json.dumps({"kind": item_kind, "purged": True}),
                    now,
                ),
            )
            conn.execute(
                "UPDATE language_profiles SET memory_revision = ?, updated_at = ? WHERE profile_id = ?",
                (new_rev, now, profile["profile_id"]),
            )

        return {
            "deleted": True,
            "item_id": item_id,
            "kind": item_kind,
            "previous_revision": current_rev,
            "committed_revision": new_rev,
            "invalidated_feedback_ids": invalidated_feedback_ids,
            "canceled_stale_jobs": canceled_cursor.rowcount,
        }

    def delete_account(self, owner_id: str) -> dict[str, Any]:
        """Purge all learner data for the authenticated owner via ON DELETE CASCADE."""
        with self.db.transaction() as conn:
            cur = conn.execute("DELETE FROM learners WHERE owner_id = ?", (owner_id,))
        return {"owner_id": owner_id, "deleted": cur.rowcount > 0}

    def retrieve(
        self,
        owner_id: str,
        locale: str,
        feature_key: str | None = None,
        limit: int = 12,
    ) -> dict[str, Any]:
        return retrieve_evidence(
            self.db,
            owner_id=owner_id,
            locale=locale,
            feature_key=feature_key,
            limit=limit,
        )
