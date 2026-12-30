# Persistent, Portable Shared Learner Memory — v0.5

[Documentation index](README.md) · [Agent design](AGENT_DESIGN.md) · [API and data](API_AND_DATA_CONTRACTS.md)

> **v0.5 code-verified reference (`main` @ `397ceef`):** Describes the exact SQLite WAL schema (`backend/db/database.py`), sole-writer repository (`backend/memory/service.py`), and retrieval helpers (`backend/memory/retrieval.py`).

## 1. Implemented Architecture

- **Sole writer:** `MemoryService` (`backend/memory/service.py`) executes all memory mutations inside `Database.transaction()` (`threading.RLock()` + `BEGIN IMMEDIATE` + `PRAGMA foreign_keys = ON` + WAL mode).
- **Read-only consumers:** `FL` and `PG` never receive a `MemoryService` or DB handle.
- **Scoped agents:** `AMA` proposes assessment-domain `candidate` hypotheses; `UMA` (both reply job and 5-turn AI Tutor) proposes user-statement-domain facts and disputes.
- **Cross-provider portability:** All roles share one provider-neutral SQLite profile (`owner_id`, `locale`). Switching `ama_model`, `uma_model`, `fl_model`, or `pg_model` via `PATCH /api/v1/me/models` (or `.env`) operates on the exact same `memory_revision` and snapshot.

## 2. Actual SQLite Schema (16 Tables, `backend/db/database.py`)

| Table | Primary Key / Unique Constraints | Purpose |
| --- | --- | --- |
| `learners` | `owner_id` | Owner root (`ON DELETE CASCADE` deletes all child rows) |
| `model_configs` | `owner_id` | Per-owner `{ama,uma,fl,pg}_{provider,model}` |
| `consent_events` | `consent_id` | Append-only purpose/granted/version log |
| `language_profiles` | `profile_id`; `UNIQUE(owner_id, locale)` | Monotonic `memory_revision` per `(owner_id, locale)` |
| `generated_passages` | `passage_id` | PG outputs, `based_on_revision`, `referenced_memory_ids_json`, `provider`, `model_id`, `used_fallback` |
| `sessions` | `session_id` | Bound passage snapshot, `snapshot_version`, `frozen_assessment_ids_json` |
| `assessments` | `assessment_id`; `UNIQUE(owner_id, session_id, attempt_key)` | Scores, quality (`snr_db`, `asr_confidence`), `duration_ms`, `normalized_json`, `raw_snapshot_json` |
| `evidence_units` | `evidence_id` | Word-level observations (`unit_kind='word'`, `feature_key = "{locale}:word:{normalized}"`, `label_source='provider_named'`) |
| `user_facts` | `fact_id` | Preferences, goals, self-reports (`scope`, `fact_type`, `canonical_key`, `value_json`, `source_kind`, `source_message_id`, `expires_at`, `status`, `revision`, `supersedes_fact_id`) |
| `hypotheses` | `hypothesis_id`; `UNIQUE(owner_id, locale, feature_key)` | AMA patterns (`status`: `candidate` or `invalidated`, `confidence`: `low`/`medium`/`high`, `disputed`, `dispute_reason`, `support_evidence_ids_json`, `refute_evidence_ids_json`, `limitation`) |
| `shared_reports` | `PRIMARY KEY(profile_id, revision)` | Cached compact report (`shared-report/1`); cleared/invalidated on writes/edits/deletes |
| `feedbacks` | `feedback_id` | FL outputs (`mode`, `based_on_revision`, `assessment_ids_json`, `referenced_memory_ids_json`, `invalidated`) |
| `learner_replies` | `message_id`; `UNIQUE(owner_id, feedback_id, client_message_id)` | Raw reply text tied to `feedback_id` |
| `memory_events` | `event_id` | Audit log (`revision`, `action`, `actor_role`, `model_id`, `target_id`, `evidence_refs_json`, `detail_json`) |
| `deleted_tombstones` | `tombstone_id` | Minimal tombstones (`item_kind`, `item_id`, `source_message_id`, `canonical_key`, `feature_key`, `deleted_at_revision`, `created_at`) |
| `agent_jobs` | `job_id`; `UNIQUE(owner_id, idempotency_key)` | Persisted AMA/UMA job queue and results |

**Indexes created in `SCHEMA_SQL`:** `idx_gen_passages_owner`, `idx_sessions_owner_locale`, `idx_assessments_profile`, `idx_assessments_session`, `idx_evidence_feature`, `idx_evidence_assessment`, `idx_facts_owner_locale`, `idx_facts_key`, `idx_hypotheses_owner_locale`, `idx_feedbacks_owner`, `idx_events_profile`, `idx_tombstones_owner`, `idx_jobs_owner`.

*(No vector store or embeddings are used — all retrieval is deterministic SQL.)*

## 3. Implemented Write, Supersession, Expiry & Deletion Semantics

### Optimistic Revision CAS
Every mutation (`apply_user_fact_changes`, `apply_assessment_hypothesis`, `record_dispute`, `edit_memory_item`, and `delete_memory_item` when `expected_revision` is passed) compares `language_profiles.memory_revision == expected_revision` inside a `BEGIN IMMEDIATE` transaction. Mismatches raise `RevisionConflictError` (HTTP `409`, or `status: "canceled"` inside jobs).

### Supersession & Expiry
- `SINGLE_VALUED_PREFERENCE_KEYS = {"explanation_language", "feedback_tone", "difficulty_preference", "target_dialect"}`.
- Upserting any `preference` (or key in that set) marks prior active matching `(owner_id, locale, canonical_key, fact_type)` rows as `status = 'superseded'` and links `supersedes_fact_id`.
- Upserting any `goal` supersedes prior active goals with the same `canonical_key`.
- Relative durations (`duration_kind="relative"`, `duration_days`) compute `expires_at = now + timedelta(days=duration_days)` using the controllable `as_of` clock.
- `get_memory_snapshot()` evaluates expiry dynamically (`effective_status = "expired"` when `expires_at <= as_of`). Expired items are excluded from `build_compact_report()`.

### Evidence Scoping
- `apply_assessment_hypothesis()` validates that every ID in `support_evidence_ids + refute_evidence_ids` exists in `evidence_units` for the exact `(owner_id, locale)` scope, otherwise raises `ScopeViolationError`.
- P0 statuses are strictly `"candidate"` and `"invalidated"`; confidences are `"low"`, `"medium"`, `"high"`.

### Real Deletion & Tombstone Fencing (`delete_memory_item`)
1. Deletes the row content from `user_facts` or `hypotheses` (`DELETE FROM ...`).
2. Writes a minimal row in `deleted_tombstones`.
3. Clears all cached `shared_reports` for that `profile_id`.
4. Marks any `feedbacks` row whose `referenced_memory_ids_json` contains `item_id` as `invalidated = 1`.
   - `GET /api/v1/feedback/{id}` redacts `feedback_text`, clears `referenced_memory_ids`, and nulls `next_suggestion`.
   - Both `uma.py` `feedback_text` SQL queries enforce `AND invalidated = 0` so deleted content cannot leak back into UMA prompts.
5. Cancels `queued`/`processing` `agent_jobs` in `(owner_id, locale)` with `expected_revision <= current_rev` (`'Fenced by user deletion'`).
6. Deletes matching `memory_events` rows (`target_id = item_id`) and logs a content-free `user_delete` event (`{"kind": item_kind, "purged": true}`).
7. **Two-layer anti-resurrection fencing:**
   - **Facts:** `apply_user_fact_changes()` rejects any replay of a tombstoned `source_message_id`.
   - **Hypotheses:** `apply_assessment_hypothesis()` rejects both stale jobs (`deleted_at_revision > expected_revision`) **and** later jobs that cite **only pre-deletion evidence** (requires at least one `support_evidence_ids` entry with `created_at > tombstone.created_at`).

### Account Deletion
`delete_account(owner_id)` runs `DELETE FROM learners WHERE owner_id = ?`, cascading across all 15 child tables.

## 4. Retrieval (`backend/memory/retrieval.py`)

- `retrieve_evidence(db, owner_id, locale, feature_key=None, limit=12, low_score_threshold=75.0, high_score_threshold=85.0)` — bounded (`1..50`) SQL lookup returning both `support_evidence_ids` (`error_type != 'None'` or `accuracy_score < 75.0`) and `refute_evidence_ids` (`accuracy_score >= 85.0`) plus `distinct_session_count`.
- `find_recurring_word_patterns(db, owner_id, locale, low_score_threshold=75.0, high_score_threshold=85.0, min_observations=2)` — groups all word-level `evidence_units` by `feature_key`, retains both `support` and `refute` IDs, filters to `len(support) >= min_observations`, and sorts by `(support_count, distinct_sessions)`.
- `build_compact_report()` summarizes the **10 most recent** succeeded assessments (`recent_assessments`), active non-expired facts, and non-invalidated hypotheses into `shared-report/1`.

## 5. Known Gaps (Deferred or Not Yet Built)

- **Scope precedence:** `user_facts.scope` stores `"profile"` or `"global"`, but queries in `get_memory_snapshot()` filter strictly by `owner_id = ? AND locale = ?` — cross-locale global preference lookup is not yet wired.
- **Frontend preference sync:** `frontend/src/services/userPreferences.ts` stores `voxtrace.practice_prefs.v1` and `voxtrace.onboarding.v1` only in browser `localStorage` (not synced to SQLite `user_facts` and not keyed per `userId`).
- **Evidence unit granularity:** `routes.py:394` writes only `unit_kind = 'word'` rows to `evidence_units` (phoneme/syllable slots remain inside `assessments.normalized_json`).
- **Export / import:** versioned JSON export/import schema with checksum manifest is not implemented yet.
- **Richer hypothesis lifecycle:** `supported`, `rejected`, `improving`, `contested`, `resolved` remain post-hackathon extensions (only `candidate` / `invalidated` + `disputed` bool are implemented).
- **Memory provenance UI:** `/progress` shows AMA hypotheses and `memory_events` exist in SQLite and `GET /api/v1/me/memory/{locale}`, but a dedicated judge-facing provenance/revisions diff UI is not yet built.
