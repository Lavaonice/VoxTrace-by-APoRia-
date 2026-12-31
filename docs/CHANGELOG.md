# Architecture & Implementation Changelog — v0.5

[Index](README.md)

## v0.6 — 30 December 2026 (Continuous Azure Assessment, Bigger Passages & 3 English Varieties)

- **Continuous Azure Speech assessment (applied from uploaded patch `VoxTrace_continuous_assessment_(1).patch`):**
  - Replaced single-shot `recognize_once_async()` with `start_continuous_recognition_async()` in `backend/speech/azure_adapter.py` (`enable_miscue=False`, `wave.open()` integrity validation, bounded wait, Windows handle release in `finally:`).
  - Added `backend/speech/aggregation.py` (`azure-continuous/1`) and `backend/speech/alignment.py` (deterministic NFC/casefold alignment, `autojunk=False`, CJK character fallback).
  - Updated `normalizer.py`, `routes.py` (`run_in_threadpool` + post-recognition idempotency check + `memory_eligible` gating), `retrieval.py`, `memory/service.py` (separate `azure_speech` vs. `voxtrace_derived` cohorts), `ama.py`, `fl.py`, `uma.py`, `api.ts`, `progressService.ts`, `umaService.ts`, `ProgressPage.tsx`, and `SpeechAssessmentResultsPage.tsx`.
  - Added `tests/test_continuous_assessment.py` (11/11 passing).
- **Upgraded Passage Generator (`backend/agents/pg.py`, `backend/api/schemas.py`, `PracticeSetupPage.tsx`):**
  - Raised `target_length_words` cap from `80` → `200` (`default=24`), frontend presets to `Short: 24 / Medium: 55 / Long: 95`, and `max_tokens` from `500` → `1200`.
  - Added explicit `min_words`/`max_words`, `target_sentences`, anti-repetition, and regional-English prompts plus `_quality_issue()` check triggering paid fallback retry with `length_warning` (no hardcoded fallback passages).
- **Synced 3 English varieties (`en-US`, `en-GB`, `en-IN` → 14 locales total):**
  - Added `en-GB` (`English (UK)`) and `en-IN` (`English (India)`) to `backend/speech/locales.py` (with curated starter passages and live-verified `named_phonemes=False`, `grapheme_labels=True`), `userPreferences.ts`, `LandingPage.tsx`, `PracticeSetupPage.tsx`, `ReadingAssessmentPage.tsx`, `LegacyAssessmentTestPage.tsx`, and `SlideOutDrawer.tsx`.
- **Merged earlier on `origin/main`:** PR #6 (`34b90f3` — `ProtectedRoute.tsx`, auth/nav fixes, untracked `frontend/reference/`).

---

## v0.5 — 29 December 2026 (Code-Verified Documentation Audit + Sprint Commits)

Aligns the entire `docs/` suite line-by-line with `main` (`397ceef`) and records what was implemented across commits `fa499d7` → `397ceef`. No application code was changed in the docs audit.

### Key Shipped Changes (`fa499d7` → `397ceef`)
- **`fa499d7`** — Integrated **Supabase Auth** across backend (`backend/api/auth.py`, `/auth/v1/user` JWT verification with 60s SHA-256 cache, `GET /api/v1/auth/me`) and frontend (`AuthContext.tsx`, `supabase.ts`, Bearer header in `api.ts`). Scoped browser caches per `owner_id`/`userId` (`progressService.ts`, `umaService.ts`, `useConversationHistory.ts`). Learner memory remains in local SQLite.
- **`e8237ee`** — Added `disable_reasoning=True` (`reasoning: {"enabled": false}`) to `pg.py`, `fl.py`, and `ama.py` (`adapter.py`) so OpenRouter Nemotron 3.5 models return JSON instead of exhausting tokens on hidden reasoning. Allowlisted `nvidia/nemotron-3.5-super-vl:free` and `nvidia/nemotron-3.5-lightning:free` in `backend/config.py`.
- **`89a8db4`** — Blocked deleted-hypothesis resurrection from pre-deletion evidence in `backend/memory/service.py` (requires at least one `support_evidence_ids` record strictly newer than the latest tombstone). Removed raw `feedback.model_id` badge on `/results` (shown only on fallback). Rewrote root `README.md`.
- **`eb61df0`** — Hardened `backend/config.py` with `_env_str`/`_env_int`/`_env_float`/`_env_bool` so blank env vars safely fall back to defaults. Synced defaults across `config.py`, `.env.example`, and `README.md`. Removed hardcoded fallback passages from `pg.py` (primary → single retry on `PG_PAID_FALLBACK_MODEL` → HTTP `503`). Added live **5-turn UMA AI Tutor** (`POST /api/v1/coach/chat`, `run_uma_coach_turn`) with silent extraction, zero internal JSON/model IDs leaked, `503` on LLM error, `X / 5 TURNS` UI, `New chat`, and `← Practice again`. Added `All Languages` + practiced-language filter (`#progress-language-filter`) on `/progress`.
- **`397ceef`** — Blocked invalidated-feedback leaks (`AND invalidated = 0` in both `uma.py` SQL queries + redaction in `GET /api/v1/feedback/{id}` and `/results`). Added live 6-call FL benchmark (`tests/benchmark_memory_vs_nomemory.py` → `docs/benchmarks/memory_vs_nomemory.{md,json}`). Fixed `Practice Again` to retry the exact same passage, added non-named-phoneme notice on `/results`, dynamic `SESSION`/`PASSAGE` counters on `/assess`, `STEP 02 OF 02 · PREVIEW` footer on `/practice`, `6H`/`24H`/`7D`/`15D` timeframe selector on `/progress`, landing-page language persistence (`GLOBE_ID_TO_LOCALE`), and routed `Start Practice` CTAs to `/practice`.

### Known Active Bugs Recorded in v0.5 Docs
- **Azure single-shot cutoff:** `backend/speech/azure_adapter.py:76` uses `recognize_once_async()`, truncating recordings past ~30s (confirmed in DB at `30.37s`, `31.10s`, `30.43s`).
- **PG short passages:** `nvidia/nemotron-3.5-lightning:free` under-generates word counts (avg `15.8` words in DB) and repeats target hypothesis clauses; `pg.py` has no length validation/retry.
- **Minor code/doc drift:** `backend/main.py:40-42` OpenAPI description still mentions Gemma 4 for FL/PG; `backend/db/database.py:311` migration default still references `google/gemma-4-26b-a4b-it:free`; `ALLOW_DEV_USER_HEADER` still defaults to `true`.

---

## v0.4 — 27 December 2026 (Dual-Provider Localhost Sprint + Passage Generator)

Superseded v0.3's OpenRouter-only model plan and postponed cloud deployment until the complete localhost system was integrated.

| Area | v0.3 | v0.4 Decision | Rationale |
| --- | --- | --- | --- |
| LLM providers | OpenRouter for all roles | **Two providers:** OpenAI direct (**UMA**) + OpenRouter (**AMA**, **FL**, **PG**) | Strong semantic reasoning for UMA + cross-provider PS08 portability |
| Passage generation | Not separated | Added **PG — Passage Generator** (stateless, read-only LLM service; **not** an autonomous memory agent) | Generates adaptive reading passages from AMA weaknesses + UMA preferences/goals |
| Infrastructure | FastAPI + Postgres/Supabase target | **Localhost-first:** FastAPI + SQLite WAL + React/Vite | Finish and verify the complete working loop before cloud deployment |
| Privacy (OpenAI) | Not specified | OpenAI data-sharing incentive permitted **only** for synthetic demo/eval traffic | Prevents accidental exposure of real learner data |

---

## v0.3 — 26 December 2026 (Initial Multi-Role Architecture)

Initial design decisions establishing VoxTrace's architecture:

| Area | Earlier Draft | v0.3 Decision | Rationale |
| --- | --- | --- | --- |
| Role separation | Single combined agent | Two memory agents (**AMA**, **UMA**) + read-only **FL** | Separates background consolidation, reply extraction, and foreground feedback |
| Feedback generation | Agent loop per response | Single fast **FL** call with full normalized session + compact report | Keeps user-facing feedback fast while AMA updates in background |
| Second agent scope | Exercise planner | **UMA** extracts preferences, goals, corrections, and disputes from replies | Demonstrates bidirectional inter-agent memory sharing (PS08) |
| Model hosting | Local Qwen on Azure VM | Hosted APIs first; 8 GiB Azure VM + Qwen deferred | Avoids VM provisioning overhead during sprint |
| MVP scope | Multi-worker queue, 8-state hypotheses, full export/import | Simple persisted jobs, `candidate`/`invalidated`, fact supersession/expiry/delete | Matches deadline while keeping core PS08 guarantees |
| Evaluation artifacts | Unstructured notes | Synthetic Azure benchmark CSVs/JSONs in `docs/benchmarks/` | Preserves reproducible synthetic measurements |

## Definition of "Agent" in VoxTrace

- **FL** and **PG** are strictly read-only single-call services (not autonomous agents).
- **AMA** runs a bounded inspect-then-decide loop (`get_history` / `get_hypothesis`) and must cite only inspected evidence IDs.
- **UMA** chooses among structured actions (`propose_fact_changes`, `dispute_hypothesis`, `clarification`, `noop`) and silently extracts validated facts/disputes during 5-turn tutoring.
- Deterministic backend code (`MemoryService`) handles auth, statistics, CAS revisions, tombstones, and atomic commits.

## Evidence Integrity Rules

- User self-reports never overwrite provider acoustic measurements.
- Generated feedback text is never stored as authoritative evidence.
- Aggregate scores are not treated as definitive phonetic diagnoses.
- Temporary goals expire via `as_of` clock evaluation and do not overwrite unrelated durable preferences.
- Empty provider phoneme/syllable labels remain `null` (`unlabeled_slot`), never fabricated.
