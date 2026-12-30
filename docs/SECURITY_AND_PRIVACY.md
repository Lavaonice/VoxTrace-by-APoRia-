# Security, Privacy & Responsible Research — v0.5

[Documentation index](README.md) · [Memory](MEMORY_DESIGN.md) · [Research](RESEARCH_ROADMAP.md)

> **v0.5 code-audit note (`main` @ `397ceef`):** Separates controls that are **implemented in code right now** from **open pre-submission / production gaps** and future human-subject research safeguards. This is an engineering baseline, not legal compliance certification.

## 1. Implemented Security & Privacy Controls

| Control | Actual Implementation | Verified By |
| --- | --- | --- |
| **Supabase Auth JWT verification** | `backend/api/auth.py` validates Bearer JWTs via `GET {SUPABASE_URL}/auth/v1/user` (works with HS256 & ES256; requires **no** `service_role` key or JWT secret). Cached in memory for **60s keyed by SHA-256 hash** (never raw token; cleared above 256 entries) | `test_supabase_auth_me_and_jwt_verification` |
| **Server-bound `owner_id`** | Every endpoint derives `owner_id` via `Depends(get_current_owner)`; request bodies never supply authority | `test_two_user_isolation_and_account_delete` |
| **Ownership scoping & anti-IDOR** | Sessions, attempts, feedbacks, jobs, generated passages, facts, hypotheses, edits, deletes all filter by `owner_id` (and `locale` where applicable); cross-user lookups return `404` | `test_two_user_isolation_and_account_delete`, `tests/run_3user_simulation.py` (`all_isolated: True`) |
| **Per-user browser cache isolation** | Assessment caches (`progressService.ts`) and AI Coach conversation histories (`useConversationHistory.ts` key `voxtrace.ai_coach.conversations.v1.<userId>`) are scoped per `owner_id`/`userId` | Code inspection (`main` @ `fa499d7`) |
| **Model & provider allowlisting** | `PATCH /api/v1/me/models` validates provider + model membership against `PROVIDER_MODEL_ALLOWLIST` | `test_model_switch_portability` |
| **Read-only FL & PG** | Neither `backend/agents/fl.py` nor `backend/agents/pg.py` receives `MemoryService` or DB connections | Code inspection |
| **Prompt injection & untrusted text guards** | `UMA` treats learner text as data; `_INJECTION_RE` blocks cross-user/SQL/override phrases in `_fallback_parse_reply()` and silent coach writes; canonical keys strictly allowlisted in Python | `test_ama_hypothesis_with_counter_evidence_and_uma_full_lifecycle`, `test_uma_receives_feedback_text_and_validates_fact_keys` |
| **No leaked internal memory in AI Tutor** | `POST /api/v1/coach/chat` omits `model_id`, `revision`, and raw memory objects from its response; system prompt forbids mentioning JSON/IDs/revisions | `test_uma_coach_chat_5_turns_and_silent_memory_extraction` |
| **Invalidated-feedback leak prevention** | `DELETE /api/v1/me/memory/{locale}/items/{id}` sets `invalidated = 1` on referencing feedbacks; `GET /api/v1/feedback/{id}` redacts `feedback_text`, clears `referenced_memory_ids`, nulls `next_suggestion`; both `uma.py` SQL queries filter `AND invalidated = 0` | `test_delete_memory_fences_stale_job_and_invalidates_feedback` |
| **Tombstone anti-resurrection fencing** | Blocks stale jobs, replay of deleted `source_message_id`, and recreating deleted hypotheses from pre-deletion evidence | `test_delete_memory_fences_stale_job_and_invalidates_feedback`, `test_deleted_hypothesis_not_recreated_from_old_evidence` |
| **Account deletion cascade** | `DELETE /api/v1/me/account` deletes `learners` row; `ON DELETE CASCADE` removes all 15 child tables | `test_two_user_isolation_and_account_delete` |
| **Upload & message bounds** | WAV magic header check (`RIFF`/`WAVE`), `MAX_AUDIO_BYTES = 10 MB`, `MAX_MESSAGE_CHARS = 2000`, temp WAV deleted immediately when `TemporaryDirectory` exits | `backend/speech/azure_adapter.py`, `backend/api/routes.py` |
| **Secret hygiene** | `.env`, `frontend/.env.local`, and `backend/*.db*` are gitignored; `/healthz` returns booleans only, never key material | `test_healthz_and_locales` |

## 2. Open Security & Privacy Gaps (Honest Disclosure)

| Risk / Gap | Exact Code Location | Status |
| --- | --- | --- |
| **Dev auth header bypass defaults to `true`** | `backend/config.py:180` (`_env_bool("ALLOW_DEV_USER_HEADER", True)`) and `.env.example:31` | **Open P0:** when `DEMO_API_TOKENS` is empty, `X-User-Id` is accepted even if Supabase Auth is configured. Set `ALLOW_DEV_USER_HEADER=false` outside local demo/test runs |
| **`localStorage` preferences not user-scoped** | `frontend/src/services/userPreferences.ts:10-11` (`voxtrace.practice_prefs.v1`, `voxtrace.onboarding.v1`) | **Open P0/P1:** shared across users in the same browser profile and not synced to SQLite `user_facts` |
| **Consent withdrawal does not gate all endpoints** | `backend/memory/service.py:264` | Withdrawing `memory_processing` / `service_processing` cancels `queued`/`processing` jobs, but `uploadAttempt`, `createFeedback`, and `coachChat` do not yet query latest `consent_events` before calling external APIs |
| **No HTTP rate limiting / brute-force protection** | `backend/main.py` / `routes.py` | Relies on upstream OpenRouter/OpenAI limits and local-only binding (`127.0.0.1`) |
| **Raw provider JSON retained in SQLite** | `assessments.raw_snapshot_json` (`backend/db/database.py:111`) | Retained for debugging/audit until `delete_account()`; no automatic TTL purge job yet |
| **Learner reply text retained on item delete** | `learner_replies.message_text` | Deleting a fact writes a tombstone and deletes matching `memory_events`, but does not currently redact the original `learner_replies` text row |
| **TLS / reverse proxy / RLS** | Localhost HTTP (`127.0.0.1`) | Required before any public hosting or real learner pilot |
| **Dual-provider third-party routing** | `OPENAI_API_KEY` (UMA) & `OPENROUTER_API_KEY` (AMA/FL/PG) | Verify provider retention/training policies before sending real learner data. Any OpenAI data-sharing incentive must be used **only** for synthetic demo/eval traffic |

## 3. Data Classes & Handling

| Data | Classification | Current Handling |
| --- | --- | --- |
| Credentials (`AZURE_SPEECH_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `SUPABASE_ANON_KEY`) | Secret / config | Local `.env` & `frontend/.env.local` only (gitignored); never put Supabase `service_role` key in frontend |
| Identity / email (`Supabase Auth`) | Personal | Managed by Supabase Auth; backend stores UUID `owner_id` only |
| Voice recordings | Sensitive personal | Converted in-browser to WAV, sent to backend, written to ephemeral `TemporaryDirectory`, forwarded to Azure Speech, deleted immediately after SDK call (not persisted in SQLite) |
| Transcript, scores, evidence units | Personal learner data | Scoped to `(owner_id, locale)` in `backend/voxtrace.db` |
| User replies, facts, hypotheses, feedbacks | Personal learner data | Scoped in SQLite; user can inspect/edit/delete via `/me/memory/*` or delete account via `/me/account` |
| Synthetic fixtures & benchmarks | Non-learner test data | Committed summaries in `docs/benchmarks/` clearly labeled synthetic TTS / seeded payloads |

## 4. Responsible Feedback & Research Gate

- VoxTrace is an opt-in practice tool, **not** an examiner or clinical speech diagnosis.
- Experimental locales (`fa-IR`, `ps-AF`) and unnamed-phoneme locales are explicitly warned in `normalizer.py` and `/results`.
- All benchmark audio in `docs/benchmarks/` is synthetic Azure Neural TTS or seeded test payloads.
- Before recruiting any real learners (including university pilots at JNU/EFLU), obtain faculty/ethics approval (e.g., JNU IERB / EFLU permissions), publish explicit retention periods, disable `ALLOW_DEV_USER_HEADER`, serve over HTTPS, and use separate purpose-specific consent for raw audio retention, research annotation, and model training. No institutional endorsement or approval is claimed.
