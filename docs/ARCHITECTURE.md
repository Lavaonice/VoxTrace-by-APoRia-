# System Architecture — v0.5

[Index](README.md) · [Agent design](AGENT_DESIGN.md) · [Memory](MEMORY_DESIGN.md) · [API contracts](API_AND_DATA_CONTRACTS.md)

> **v0.5 code-verified architecture (`main` @ `397ceef`, 29 December 2026):** VoxTrace is a **local-first** full-stack system (React/Vite + FastAPI + SQLite WAL) with **Supabase Auth** for optional JWT identity verification and **two live LLM providers** (**OpenAI direct** for UMA; **OpenRouter** for AMA, FL, and PG). Cloud hosting of the backend/DB (HF Spaces, Postgres, Cloudflare Pages/R2, Redis, local Qwen VM) remains deferred.

## 1. Implemented Modules

| Module | Actual File(s) | Provider / Technology | Responsibilities |
| --- | --- | --- | --- |
| Web frontend | `frontend/src/` (`http://127.0.0.1:5173`) | React 18 + Vite 6 + TypeScript + Tailwind + Framer `motion` + `@supabase/supabase-js` | 11 routes (landing, auth, onboarding, dashboard, practice setup, live WAV reading, results, progress, 5-turn AI Coach, legacy harness) |
| FastAPI backend | `backend/main.py`, `backend/api/` (`http://127.0.0.1:8000`) | FastAPI `0.4.0-mvp`, Uvicorn, Pydantic v2 | Auth resolution, validation, passage binding, session/attempt orchestration, job dispatch, CORS |
| Auth verification | `backend/api/auth.py` | Supabase Auth (`/auth/v1/user`) + 60s SHA-256 token cache; optional `DEMO_API_TOKENS` & `X-User-Id` | Server-derived `owner_id` (never read from request body); 401 when Supabase enabled without valid token/dev header |
| Speech provider | `backend/speech/azure_adapter.py` | Microsoft Azure AI Speech SDK (`centralindia`) | Scripted pronunciation assessment (`HundredMark`, `Phoneme`, `enable_miscue=True`, default SAPI alphabet). **Caveat:** uses `recognize_once_async()` |
| Deterministic normalizer | `backend/speech/normalizer.py`, `locales.py` | Python | Produces `assessment/1`; preserves `null` vs `0.0`, unnamed subword slots, `label_source`, NFC comparison normalization, `difflib` transcript alignment candidates |
| Shared durable memory | `backend/db/database.py` | SQLite (WAL mode + `PRAGMA foreign_keys = ON`), **16 tables** | Thread-locked `BEGIN IMMEDIATE` transactions; auto-migration helper `_migrate_model_configs` |
| Multi-provider LLM client | `backend/llm/adapter.py` | `httpx` client (`MultiProviderLLMClient`) | Supports `openai`, `openrouter`, and `fallback`; JSON extraction; `max_completion_tokens` for OpenAI `gpt-5*`; `reasoning: {enabled: false}` on OpenRouter when `disable_reasoning=True`; retry on `429`/`5xx`/`400` |
| **AMA** (Agent 1) | `backend/agents/ama.py` | OpenRouter · `nvidia/nemotron-3.5-super-vl:free` | Bounded inspect-then-decide loop (`max_steps=6`) with `get_history` / `get_hypothesis`; commits `candidate` hypotheses via `MemoryService` |
| **UMA** (Agent 2) | `backend/agents/uma.py` | OpenAI direct · `gpt-5.4-mini-2026-03-17` | Post-feedback reply extraction (`run_user_memory_agent`) + live 5-turn AI Tutor (`run_uma_coach_turn`) with silent memory extraction |
| **FL** (read-only) | `backend/agents/fl.py` | OpenRouter · `nvidia/nemotron-3.5-super-vl:free` | Full normalized current session + compact committed historical report → feedback (`memory_backed` / `no_memory`); deterministic fallback |
| **PG** (read-only) | `backend/agents/pg.py` | OpenRouter · `nvidia/nemotron-3.5-lightning:free` + paid retry `google/gemma-4-26b-a4b-it` | Stateless adaptive passage generator; **no hardcoded passage fallback** → HTTP `503` on failure |
| Memory service | `backend/memory/service.py`, `retrieval.py` | Deterministic sole-writer repository | `(owner_id, locale)` scoping, CAS revisions, expiry (`as_of`), preference supersession, tombstone fencing, deletion invalidation |
| Job execution | `backend/jobs/runner.py` | `agent_jobs` SQLite table + `ThreadPoolExecutor(max_workers=2)` | Idempotent enqueue, `run_sync` option (used by frontend & tests), status transitions (`queued → processing → succeeded | clarification | noop | deferred | failed | canceled`) |

> **Minor code-drift note:** `backend/main.py` lines 40–42 still describe `FL` as "Gemma 4 31B" and `PG` as "Gemma 4 26B A4B" in the FastAPI OpenAPI description string, and `backend/db/database.py:311` still uses `google/gemma-4-26b-a4b-it:free` in `_migrate_model_configs` for legacy column creation. Runtime defaults for new profiles come from `backend/config.py` (`nvidia/nemotron-3.5-super-vl:free` for `AMA`/`FL`, `nvidia/nemotron-3.5-lightning:free` for `PG`).

## 2. Implemented Data Flow

```mermaid
flowchart TD
    U[Learner browser · React/Vite :5173] -->|Bearer JWT via Supabase Auth| API[FastAPI :8000]
    U -->|16 kHz mono PCM WAV| API
    API -->|recognize_once_async| AZ[Azure AI Speech · centralindia]
    AZ --> NORM[normalizer.py · assessment/1]
    NORM --> DB[(SQLite WAL · 16 tables)]
    API -->|Full session + prior compact report| FL["FL · OpenRouter (read-only)"]
    FL -->|Feedback or deterministic fallback| U
    API -->|Locale + difficulty + words + report| PG["PG · OpenRouter (read-only, paid retry)"]
    PG -->|Passage or HTTP 503| U
    U -->|Post-feedback reply| API
    U -->|AI Tutor turn 1..5| API
    API -->|UMA coach turn| UMAC["UMA · OpenAI gpt-5.4-mini"]
    API -->|Background JobRunner| AMA["AMA · OpenRouter Nemotron 3.5"]
    API -->|Background JobRunner| UMA["UMA · OpenAI gpt-5.4-mini"]
    AMA -->|Scoped read + proposal| MEM[MemoryService · sole writer]
    UMA -->|Scoped read + proposal| MEM
    UMAC -->|Silent validated extraction| MEM
    MEM --> DB
    DB -->|Latest committed report| FL
    DB -->|Latest committed report| PG
```

No model holds database credentials, raw SQL, arbitrary shell access, or cross-user owner parameters. Backend auth resolves `owner_id` before any agent or service method runs.

## 3. Session, Feedback, Reply, and Tutor Sequences

1. **Practice setup (`/practice`):** Loads `/api/v1/locales`, restores last-used language/difficulty from `localStorage` (`userPreferences.ts`), calls `POST /api/v1/passages/generate`, previews passage (`STEP 02 OF 02 · PREVIEW`), and hands off to `/assess`.
2. **Reading & assessment (`/assess`):** Captures mic audio via `MediaRecorder`, converts to **16 kHz mono 16-bit PCM WAV** in-browser (`frontend/src/utils/audioToWav.ts`), creates a session (`POST /api/v1/sessions`), uploads WAV with `Idempotency-Key` (`POST /api/v1/sessions/{id}/attempts`), then calls `completeSession(..., run_sync=true)` (enqueuing AMA) and `createFeedback(..., "memory_backed")`.
   - Frontend live word highlighting uses browser `SpeechRecognition` / `webkitSpeechRecognition` (`useSpeechReadingSession.ts`) solely for visual cursor tracking while recording — scoring always comes from Azure Speech.
   - Dynamic `SESSION XX` / `PASSAGE XX` counters derive from backend history rather than hardcoded values.
3. **Results (`/results`):** Renders scores, word-level breakdown, non-named-phoneme notice for locales without provider-named phonemes, invalidated-feedback redaction text when `invalidated=true`, **Practice Again** (retries the **same passage** on `/assess`), **Generate New Passage** (`/practice`), and link to **AI Coach** (`/ai-coach`). Model ID badge is hidden unless fallback was used.
4. **Post-feedback reply (`POST /api/v1/feedback/{id}/reply`):** Persists `learner_replies`, enqueues UMA job with `Idempotency-Key = uma:{feedback_id}:{client_message_id}`, supports `run_sync`, returns `202` with `job`.
5. **AI Tutor (`/ai-coach` → `POST /api/v1/coach/chat`):** Up to **5 learner turns per conversation** (`UMA_COACH_MAX_TURNS = 5`). Sends conversation `history` (last 10 messages), `latest_feedback_text` (filtered with `AND invalidated = 0`), and private committed learner context to OpenAI `gpt-5.4-mini-2026-03-17`. Silently persists validated facts/disputes without returning internal JSON, IDs, or model names. Includes `New chat` and `← Practice again` controls.
6. **Progress (`/progress`):** Displays `All Languages` + practiced-language filter (`#progress-language-filter`), `6H` / `24H` / `7D` / `15D` timeframe selector (`#timeframe-tabs`, `x_ratio` plotting), trend chart, weak words, and recurring patterns. **Important:** there is **no** backend `/api/v1/progress/*` route — `progressService.ts` aggregates owner-scoped `localStorage` assessment caches combined with `GET /api/v1/me/memory/{locale}` hypotheses.

## 4. Concurrency, Failures, and Known Architectural Caveats

| Area | Actual Implemented Behavior | Known Limitation / Caveat |
| --- | --- | --- |
| Azure Speech recognition | `recognize_once_async().get()` in `azure_adapter.py:76` | **Active bug:** stops on first silence/pause or ~30 seconds, dropping trailing words on longer passages (see [SPEECH_ASSESSMENT.md](SPEECH_ASSESSMENT.md)) |
| Passage generation (`PG`) | Primary model → single retry on `PG_PAID_FALLBACK_MODEL` → HTTP `503` | **Active issue:** `nvidia/nemotron-3.5-lightning:free` ignores `target_length_words` (avg `15.8` words in DB) and repeats clauses when constrained by single-word hypotheses (see [AGENT_DESIGN.md](AGENT_DESIGN.md)) |
| Auth bypass flag | `ALLOW_DEV_USER_HEADER` defaults to `true` in `config.py:180` | Allows `X-User-Id` header even when Supabase Auth is configured unless explicitly set to `false` in `.env` |
| Background jobs | `ThreadPoolExecutor(max_workers=2)` + SQLite `agent_jobs` table | No multi-process distributed lease or automatic startup crash recovery of orphaned `queued`/`processing` rows |
| SQLite concurrency | `threading.RLock()` + `BEGIN IMMEDIATE` + WAL mode | Safe within one FastAPI process; PostgreSQL/RLS deferred for multi-instance deployment |
| LLM retries/errors | Bounded retry (`LLM_MAX_RETRIES=1`), timeout (`LLM_TIMEOUT_SECONDS=45.0`) | `FL` and `AMA`/`UMA` reply jobs fall back deterministically; `PG` and `/coach/chat` return HTTP `503 "LLM connection is not working."` |
| Frontend preferences | `localStorage` (`voxtrace.practice_prefs.v1`, `voxtrace.onboarding.v1`) | Not scoped by `userId` and not synced to SQLite `user_facts` (unlike assessment caches and AI Coach history, which **are** scoped per `owner_id`/`userId`) |

## 5. Actual Frontend Routes (`frontend/src/App.tsx`)

| Route | Component | Notes |
| --- | --- | --- |
| `/` | `LandingPage` | Interactive globe (`GLOBE_ID_TO_LOCALE` restores/persists last-used language); `Start Practice` routes to `/practice` |
| `/sign-in` | `SignInPage` | Supabase email/password sign-in + password reset |
| `/register` | `RegisterPage` | Supabase registration (`full_name` metadata) |
| `/onboarding` | `OnboardingPage` | Multi-step onboarding saved to `localStorage` (`voxtrace.onboarding.v1`) |
| `/dashboard` | `DashboardPage` | Learner dashboard, language/difficulty selectors, recent activity |
| `/practice` | `PracticeSetupPage` | Target language, difficulty, topic, length (`Short=18`, `Medium=36`, `Long=64`), generate & preview (`STEP 02 OF 02 · PREVIEW`) |
| `/assess` | `ReadingAssessmentPage` | Live recording, Web Speech cursor tracking, WAV conversion, submission |
| `/results` | `SpeechAssessmentResultsPage` | Scores, word diagnostics, non-named-phoneme notice, invalidated-feedback redaction, retry same passage |
| `/progress` | `ProgressPage` | Language filter, `6H`/`24H`/`7D`/`15D` trend chart, weak words, AMA patterns |
| `/ai-coach` | `AiCoachPage` | 5-turn live UMA AI Tutor (`CoachComposer`, history drawer, `LearningProfilePanel`, `← Practice again`) |
| `/legacy-assess` | `LegacyAssessmentTestPage` | Developer harness with direct WAV upload & PG/API controls |
| `*` | `<Navigate to="/" replace />` | Catch-all redirect |

## 6. Actual Repository Layout

```text
backend/
  config.py              Settings, allowlists, _env_* blank-safe helpers
  main.py                FastAPI app factory, CORS, /healthz
  speech_config.py       Standalone SpeechConfig CLI helper
  requirements.txt       Python dependencies (7 packages)
  api/
    auth.py              Supabase JWT verification, DEMO_API_TOKENS, X-User-Id
    routes.py            All /api/v1 endpoints (837 lines)
    schemas.py           Pydantic v2 request models
  agents/
    ama.py               AMA inspect-then-decide loop + deterministic fallback
    uma.py               UMA reply extraction + 5-turn live AI Coach
    fl.py                Read-only Feedback Layer + deterministic fallback
    pg.py                Stateless read-only Passage Generator (no hardcoded fallback)
  db/
    database.py          16-table SQLite WAL schema + RLock IMMEDIATE transactions
  jobs/
    runner.py            agent_jobs table + 2-worker ThreadPoolExecutor
  llm/
    adapter.py           MultiProviderLLMClient (OpenAI + OpenRouter + fallback)
  memory/
    retrieval.py         retrieve_evidence, find_recurring_word_patterns
    service.py           Sole-writer MemoryService (CAS, expiry, tombstones, cascade)
  speech/
    azure_adapter.py     AzureSpeechAdapter (recognize_once_async)
    locales.py           12 LocaleCapability definitions + curated fallback passages
    normalizer.py        normalize_azure_result (assessment/1) + transcript alignment
frontend/
  .env.example           VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
  package.json           React 18, Vite 6, Supabase JS, Motion, Tailwind
  src/
    App.tsx              11 routes
    context/AuthContext.tsx
    lib/supabase.ts
    services/            api.ts, progressService.ts, umaService.ts, learningProfileService.ts, userPreferences.ts
    hooks/               useSpeechReadingSession.ts, useUMAConversation.ts, useConversationHistory.ts, useLearningProfile.ts, useOnboardingState.ts
    pages/               10 pages + legacy/LegacyAssessmentTestPage.tsx
    components/          ai-coach/, dashboard/, landing/, layout/, onboarding/, practice/, progress/, results/
    utils/audioToWav.ts  Browser Blob -> 16 kHz mono 16-bit PCM WAV encoder
tests/
  test_backend_api.py    17 automated unit/integration tests (mocked speech/LLM/Supabase)
  benchmark_memory_vs_nomemory.py  Live 6-call FL comparison benchmark
  run_3user_simulation.py          3-user synthetic multi-session simulation
  smoke_test_live_llms.py          Live smoke check across AMA/UMA/FL/PG
  test_pronunciation_*.py / test_scenarios_12lang.py / pronunciation_helper.py
docs/                    This documentation suite + benchmarks/
.env.example             Placeholder env template
```
