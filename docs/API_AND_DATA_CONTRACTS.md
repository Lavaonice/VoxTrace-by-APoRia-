# API and Data Contracts — v0.5

[Index](README.md) · [Architecture](ARCHITECTURE.md) · [Memory](MEMORY_DESIGN.md)

> **v0.5 code-verified contract (`main` @ `397ceef`):** Documents every route actually mounted in `backend/main.py` and `backend/api/routes.py`, exact request schemas from `backend/api/schemas.py`, and exact `JobRunner` states from `backend/jobs/runner.py`.

## 1. Conventions & Authentication

- Base path: `/api/v1` (except `GET /healthz`). Local dev: `http://127.0.0.1:8000` (Vite proxies `/api/v1` or calls backend via CORS `CORS_ORIGINS`).
- Content type: JSON everywhere except `POST /api/v1/sessions/{session_id}/attempts` (`multipart/form-data` with WAV file field `audio`).
- Auth resolution (`backend/api/auth.py`):
  1. `Authorization: Bearer <token>` → matches `DEMO_API_TOKENS` map if configured, else verifies against Supabase `GET {SUPABASE_URL}/auth/v1/user` (60s SHA-256 cache).
  2. Otherwise `401` if `DEMO_API_TOKENS` is set.
  3. Otherwise `X-User-Id` header matching `^[a-zA-Z0-9._:@-]{1,128}$` **if** `ALLOW_DEV_USER_HEADER=true` (currently **defaults to `true`** in `backend/config.py:180`).
  4. Otherwise `401` if Supabase Auth is configured; `"local-demo-user"` only when unconfigured.
- `owner_id` is **never** accepted from a request body.
- Size limits (`backend/config.py`): `MAX_AUDIO_BYTES = 10 * 1024 * 1024` (10 MB), `MAX_MESSAGE_CHARS = 2000` chars.

## 2. Implemented Endpoints (19 total)

| Method & Path | Status | Purpose / Notes |
| --- | :---: | --- |
| `GET /healthz` | `200` | Liveness + booleans (`azure_speech_configured`, `supabase_auth_configured`, `openai_configured`, `openrouter_configured`), `azure_region`, configured `roles`, `version: "0.4.0-mvp"`, `db_path` filename (no secrets) |
| `GET /api/v1/auth/me` | `200` | Returns `{ owner_id, email, display_name, auth_provider }` (unauthenticated only when local default active) |
| `GET /api/v1/locales` | `200` | Returns 12 `LocaleCapability` entries with curated `passages` from `backend/speech/locales.py` |
| `POST /api/v1/passages/generate` | `200` / `503` | Stateless PG generation (`PassageGenerateRequest`). Retries paid fallback once; returns `503 "LLM connection is not working."` if both fail. Persists row in `generated_passages` |
| `POST /api/v1/coach/chat` | `200` / `503` | Live 5-turn UMA AI Tutor (`CoachChatRequest`). Returns `{ reply, turns_used, max_turns, turn_limit_reached, memory_updated }`. No raw memory IDs/model IDs leaked. `503` on LLM error |
| `POST /api/v1/sessions` | `201` | Creates session (`SessionCreateRequest`). Binds either `generated_passage_id` (owner + locale checked) or curated `exercise_id` (default first locale passage). Never trusts client reference text |
| `POST /api/v1/sessions/{session_id}/attempts` | `200` | Multipart `audio` (valid RIFF/WAVE), query `passage_version` (409 on mismatch), required `Idempotency-Key` header (1–128 chars). Replays cached `assessment/1` without re-calling Azure. Inserts `evidence_units` |
| `GET /api/v1/sessions/{session_id}` | `200` / `404` | Owner-scoped session + `frozen_assessment_ids` + ordered `attempts` |
| `POST /api/v1/sessions/{session_id}/complete` | `202` | Freezes `succeeded` assessment IDs, increments `snapshot_version`, enqueues one AMA job (`idempotency_key = ama:{session_id}:v{snapshot_version}`). Body `{ run_sync: bool }` |
| `POST /api/v1/sessions/{session_id}/feedback` | `200` | Generates read-only FL feedback (`mode: "memory_backed" | "no_memory"`, optional `as_of`), persists in `feedbacks` |
| `GET /api/v1/feedback/{feedback_id}` | `200` / `404` | Retrieves owner-scoped feedback. **If `invalidated=true`:** redacts `feedback_text` to `"This feedback referenced deleted memory and has been invalidated."`, clears `referenced_memory_ids: []`, sets `next_suggestion: null` |
| `POST /api/v1/feedback/{feedback_id}/reply` | `202` | Persists `learner_replies` (`client_message_id` idempotent), enqueues UMA job (`uma:{feedback_id}:{client_message_id}`). Body supports `as_of` and `run_sync` |
| `GET /api/v1/jobs/{job_id}` | `200` / `404` | Owner-scoped job status, `expected_revision`, `committed_revision`, parsed `result`, `error_message` |
| `GET /api/v1/me/memory/{locale}` | `200` | Snapshot (`facts`, `hypotheses`, `recent_assessments` limit 10, `events` limit 30) + freshly rebuilt `compact_report`. Query: `include_expired`, `include_superseded`, `as_of` |
| `PATCH /api/v1/me/memory/{locale}/items/{item_id}` | `200` / `400` / `404` / `409` | Direct user correction (`expected_revision`, `value`, `status`, `reason`). Independent of LLM availability |
| `DELETE /api/v1/me/memory/{locale}/items/{item_id}` | `200` / `404` / `409` | Hard delete with tombstone, report cache clear, feedback invalidation, stale-job cancel, and `memory_events` scrub. Optional query `expected_revision` |
| `GET /api/v1/me/models` | `200` | Returns owner's `model_configs` row + `provider_allowlist` |
| `PATCH /api/v1/me/models` | `200` / `400` | Updates allowlisted `{ama,uma,fl,pg}_{provider,model}` pairs (validates provider + model membership) |
| `POST /api/v1/me/consent` | `200` | Appends `consent_events` row (`purpose`, `granted`, `consent_version`). Withdrawing `memory_processing` or `service_processing` cancels `queued`/`processing` jobs |
| `DELETE /api/v1/me/account` | `200` | Deletes `learners` row; cascades across all 15 child tables via `ON DELETE CASCADE` |

> **Not implemented on backend:**
> - `GET /api/v1/me/progress/{locale}` / `GET /api/v1/progress/*` — frontend `/progress` (`frontend/src/services/progressService.ts`) currently builds trends from owner-scoped `localStorage` caches plus `GET /api/v1/me/memory/{locale}` hypotheses.
> - Portable memory JSON export/import endpoints (deferred P1).
> - Pagination on `GET /api/v1/me/memory/{locale}` (uses fixed limits: `recent_assessments` = 10, `events` = 30).

*(Count note: 1 `/healthz` + 19 `/api/v1/*` handlers = 20 routes total in FastAPI.)*

## 3. Exact Request Schemas (`backend/api/schemas.py`)

```python
SessionCreateRequest:      locale (2..16), level ("beginner"), exercise_id?, generated_passage_id?
PassageGenerateRequest:    locale (2..16), difficulty ("beginner"|"intermediate"|"advanced"),
                           target_length_words (int, default=24, ge=6, le=200), topic?, as_of?
FeedbackRequest:           mode ("memory_backed"|"no_memory", default="memory_backed"), as_of?
ReplyRequest:              message (1..2000), client_message_id (1..128), as_of?, run_sync (bool=False)
CompleteSessionRequest:    run_sync (bool=False)
MemoryItemEditRequest:     expected_revision (int >= 0), value?, status?, reason? (<=500)
ModelConfigUpdateRequest:  {ama,uma,fl,pg}_provider?, {ama,uma,fl,pg}_model?
ConsentRequest:            purpose (1..64), granted (bool), consent_version ("v1")
CoachChatTurn:             role ("user"|"assistant"), content (1..2000)
CoachChatRequest:          locale (2..16), message (1..2000), history (<=12 turns), feedback_id?, as_of?
```

## 4. `assessment/1` Contract (`backend/speech/normalizer.py`)

```json
{
  "schema_version": "assessment/1",
  "assessment_id": "asmt-...",
  "session_id": "sess-...",
  "locale": "ko-KR",
  "reference": {"passage_id": "ko-demo-1", "version": 1},
  "source": {
    "provider": "azure_speech",
    "region": "centralindia",
    "config": {"scale": "HundredMark", "granularity": "Phoneme", "miscue": true, "alphabet": "SAPI"}
  },
  "status": "succeeded",
  "capture_mode": "live_audio",
  "recognized_text": "...",
  "duration_ms": 2670.0,
  "metrics": {"accuracy": 84.0, "fluency": 99.0, "completeness": 100.0, "pronunciation": 90.2, "prosody": null},
  "quality": {"snr_db": 44.7, "asr_confidence": 0.98, "status": "ok"},
  "coverage": {"named_phoneme": false, "syllables_key_present": true, "named_syllable": false, "grapheme_labels": false},
  "words": [{"index": 0, "surface": "...", "normalized": "...", "accuracy": 92.0, "error_type": "None", "offset_ms": 70.0, "duration_ms": 1090.0, "syllables": [], "phonemes": [{"index": 0, "label": null, "label_source": "unlabeled_slot", "accuracy": 90.0, "offset_ms": 70.0, "duration_ms": 100.0}]}],
  "transcript_alignment_candidates": [],
  "warnings": []
}
```

- Missing numeric fields stay `null`; real `0` / `0.0` is preserved via `_num_or_none()`.
- Empty phoneme labels stay `label: null` with `label_source: "unlabeled_slot"`.
- Syllable labels distinguish `provider_named`, `written_fragment` (`Grapheme`), and `unlabeled_slot`; an absent `Syllables` key maps to `syllables: null` (distinct from `[]`).
- `align_transcript_candidates()` runs `difflib.SequenceMatcher` on NFC-normalized, punctuation-stripped whitespace tokens separately from Azure `ErrorType`.

## 5. `JobRunner` States (`backend/jobs/runner.py`)

```mermaid
stateDiagram-v2
    [*] --> queued
    queued --> processing
    processing --> succeeded
    processing --> clarification
    processing --> noop
    processing --> deferred
    processing --> failed
    processing --> canceled
    queued --> canceled
```

- Executor: in-process `ThreadPoolExecutor(max_workers=2, thread_name_prefix="voxtrace-job")`.
- Deduplication: `UNIQUE(owner_id, idempotency_key)` returns the existing row without re-running.
- Cancellation fence: `_execute()` checks `status == 'canceled'` both before starting and before writing the final outcome, so a deletion or consent withdrawal mid-flight is never overwritten.
- `run_sync=true` runs inline in the caller thread (used by `ReadingAssessmentPage` and automated tests). No automatic crash-recovery loop exists for orphaned `queued`/`processing` rows after a server restart.
