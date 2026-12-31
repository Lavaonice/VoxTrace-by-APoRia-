# Hackathon MVP Status, Checklist & Next Priorities — v0.5

[Index](README.md) · [Architecture](ARCHITECTURE.md) · [Evaluation](EVALUATION.md)

> **v0.5 status (`main` @ `397ceef`, 29 December 2026):** The core vertical slice is **implemented and running on localhost** (React/Vite + FastAPI + SQLite WAL + Azure Speech + OpenAI + OpenRouter + Supabase Auth), with **17/17** backend tests passing and a live **6-call FL memory comparison benchmark** saved in `docs/benchmarks/`. Below is the honest, code-verified checklist of what is done vs. what still needs work.

## 1. Code-Verified Acceptance Checklist

- [x] **Auth, session, attempt persistence & Azure live adapter:** Supabase Auth JWT verification (`/auth/v1/user`, 60s SHA-256 cache), `POST /api/v1/sessions`, idempotent WAV upload, 16 kHz mono PCM conversion (`audioToWav.ts`).
- [x] **Full normalized session + compact prior report delivered to FL:** `coverage_mode: "full_normalized_session"` in `backend/agents/fl.py` + `no_memory` mode.
- [x] **FL read-only & grounded:** No `MemoryService` or DB handle in `fl.py`; `based_on_revision` and `referenced_memory_ids` returned; model ID badge hidden on `/results` unless fallback used.
- [x] **AMA bounded inspect-then-decide loop:** `run_ama_loop` (`max_steps=6`, `get_history` / `get_hypothesis`); rejects uninspected evidence IDs (`test_ama_loop_enforces_inspection_before_citing_evidence`).
- [x] **Natural reply + 5-turn UMA AI Tutor:** `POST /api/v1/feedback/{id}/reply` (preferences, relative expiry, supersession, disputes, clarifications, no-op) + `POST /api/v1/coach/chat` (`UMA_COACH_MAX_TURNS = 5`, silent extraction, no internal JSON/IDs leaked, `503` on LLM error).
- [x] **Bidirectional agent sharing:** AMA reads UMA's `active_goals` (`read_user_goal_ids`), UMA reads AMA's `active_hypotheses` (`read_hypothesis_ids`), FL and PG read the combined committed report.
- [x] **Stateless PG with paid retry & no hardcoded fallback:** Primary `:free` → single retry on `PG_PAID_FALLBACK_MODEL` → HTTP `503 "LLM connection is not working."`.
- [x] **Direct edit/delete, tombstone fencing & invalidated-feedback leak prevention:** Blocks stale jobs, replay of deleted `source_message_id`, recreating deleted hypotheses from pre-deletion evidence, `GET /api/v1/feedback/{id}` redaction, and `AND invalidated = 0` in both `uma.py` SQL queries.
- [x] **Restart persistence & two-user isolation:** Verified in `test_persistence_across_restart`, `test_two_user_isolation_and_account_delete`, and `tests/run_3user_simulation.py` (`all_isolated: True`).
- [x] **Per-user browser cache isolation:** Assessment caches (`progressService.ts`) and AI Coach history (`useConversationHistory.ts`) scoped per `owner_id`/`userId`.
- [x] **Live FL `memory_backed` vs `no_memory` benchmark:** `docs/benchmarks/memory_vs_nomemory.md` & `.json` (`nvidia/nemotron-3.5-super-vl:free`, 6 calls, `$0`).
- [x] **Synthetic 12-language benchmarks & honest disclosures:** Preserved in `docs/benchmarks/`; experimental `fa-IR`/`ps-AF` warned; non-named-phoneme notice shown on `/results`.
- [x] **Blank env var hardening & repo hygiene:** `_env_*` helpers in `backend/config.py`; `.env`, `frontend/.env.local`, and `backend/*.db*` gitignored; `README.md` and `docs/` synced with code.

### Still Open / Needs Fixing

- [x] **Continuous Azure Speech assessment (fixes >~30s cutoff):** `start_continuous_recognition_async()` (`azure-continuous/1`), `aggregation.py`, `alignment.py`, `memory_eligible` filtering, separate `azure_speech`/`voxtrace_derived` cohorts (`tests/test_continuous_assessment.py` **11/11 OK**).
- [x] **Bigger & quality-gated PG passages + 3 English varieties (`en-US`, `en-GB`, `en-IN`):** Raised `target_length_words` cap to `200` (`Short=24`, `Medium=55`, `Long=95`), `max_tokens=1200`, added `_quality_issue()` paid retry with `length_warning`, and synced 14 locales across backend & frontend.
- [ ] **Disable `ALLOW_DEV_USER_HEADER` outside local demo mode (P0):** Currently defaults to `true` in `backend/config.py:180` and `.env.example:31`.
- [ ] **Sync frontend onboarding/practice preferences to shared SQLite memory (P0):** `frontend/src/services/userPreferences.ts` stores `voxtrace.practice_prefs.v1` and `voxtrace.onboarding.v1` in global `localStorage` (not per-`userId` and not synced to `user_facts`).
- [ ] **Capture a reproducible live model-switch artifact (P0):** Cross-provider switching is tested with mocked LLMs (`test_model_switch_portability`), not yet recorded as a live two-model JSON/markdown artifact.
- [ ] **Judge-facing memory provenance & revisions view (P1):** Surface evidence IDs, `source_message_id`, and `memory_events` audit log in the UI.
- [ ] **Retrieval precision/recall + aggregated token/latency evaluation script (P1):** Measure `precision@k`, `recall@k`, and per-role token/latency rollups.
- [ ] **Consent enforcement on live API endpoints (P1):** Gate `uploadAttempt`, `createFeedback`, and `coachChat` on latest `consent_events` status.
- [ ] **Backend progress API / rich multi-sentence advanced exercises (P1):** Optional replacement for `localStorage`-backed `/progress` aggregations.
- [ ] **Minor code-drift cleanup:** Update stale OpenAPI description in `backend/main.py:40-42` and legacy migration default in `backend/db/database.py:311`.
- [ ] **Real human microphone validation & cloud deployment (P2):** Deferred beyond localhost MVP.

## 2. Compact Demo Flow (~2 minutes)

1. **Problem & architecture:** Two scoped memory agents (**AMA**, **UMA**), read-only **FL** & **PG**, sole-writer SQLite WAL memory, Supabase Auth.
2. **Practice & assessment:** Configure language/difficulty/length on `/practice` → record 16 kHz mono WAV on `/assess` → Azure Speech scores + non-named-phoneme transparency on `/results`.
3. **FL + AMA + UMA loop:** Show `memory_backed` vs. `no_memory` FL benchmark, AMA inspect-then-decide trace, and natural preference/goal extraction via reply or 5-turn AI Tutor (`/ai-coach`).
4. **Control & isolation:** Delete a memory item → show feedback invalidation/redaction, tombstone blocking stale replay/resurrection, and separate Supabase user isolation.
5. **Honest limitations:** Synthetic TTS benchmarks, `fa-IR`/`ps-AF` experimental flags, and current single-shot Azure / PG length follow-ups.

## 3. Contributions & AI Disclosure

See root [CONTRIBUTORS.md](../CONTRIBUTORS.md) and [AI_DISCLOSURE.md](../AI_DISCLOSURE.md) for current author credits and AI coding-assistant disclosures.
