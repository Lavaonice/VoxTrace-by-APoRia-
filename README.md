# VoxTrace by APoRia

Agentic AI-powered adaptive speech assessment with persistent, portable, and shared learner memory.

Built as a **local-first** full-stack system: a React/Vite frontend talks to a FastAPI backend backed by Azure AI Speech, two independent LLM providers (**OpenRouter** and **OpenAI**), **Supabase Auth** for JWT identity verification, and a deterministic **SQLite** memory store.

## Quick Links

- **[Developer Installation Guide](DEVELOPER_INSTALLATION_GUIDE.md)** — local setup, `.env` configuration, and running live API benchmarks
- **[Documentation Index](docs/README.md)** — architecture, AMA/UMA agents, read-only FL & PG, memory design, API contracts, security, and roadmap
- **[Architecture Decision Log](docs/CHANGELOG.md)** — design decisions across iterations
- **[Evaluation & 12-Language Benchmarks](docs/EVALUATION.md)** — synthetic Azure Speech benchmark results, CSV/JSON summaries, and evaluation plan
- **[Contributors](CONTRIBUTORS.md)** & **[AI Disclosure](AI_DISCLOSURE.md)**

## Current Status

| Component | Status |
| --- | --- |
| **Azure Speech adapter & normalizer** (`backend/speech/`) | Implemented (`centralindia`); 12-language synthetic TTS benchmarks in `docs/benchmarks/` |
| **Deterministic Memory Service** (`backend/memory/`) | Implemented (SQLite WAL + foreign keys); sole writer, owner/locale isolation, optimistic revision CAS, preference supersession, goal expiry, evidence provenance, real deletion with tombstones (blocks both stale jobs and pre-deletion evidence resurrection) |
| **FastAPI backend & agents** (`backend/`) | Implemented and committed on `main`; bounded inspect-then-decide **AMA** loop, bounded-action **UMA**, read-only **FL** (`no_memory` comparison preserved), and stateless **PG** passage generator |
| **Dual-provider LLM client** (`backend/llm/`) | Implemented; supports **OpenRouter** and **OpenAI** direct with per-role model configs, JSON validation, `disable_reasoning` support, timeouts, token/latency logging, and deterministic fallback |
| **Authentication** (`backend/api/auth.py`, `frontend/src/context/AuthContext.tsx`) | Implemented; **Supabase Auth** JWT verification via `/auth/v1/user` (60s SHA-256-keyed cache). Learner memory remains in local SQLite. Dev `X-User-Id` header remains optional for local tests/demo mode |
| **React + Vite frontend** (`frontend/`) | Implemented and integrated with backend API across `/`, `/sign-in`, `/register`, `/onboarding`, `/dashboard`, `/practice`, `/assess` (16 kHz mono WAV recording), `/results`, `/progress`, `/ai-coach`, and `/legacy-assess` |
| **Per-user browser isolation** | Implemented; assessment caches and AI Coach conversation histories are scoped per `owner_id` / `userId` |
| **Automated tests** (`tests/test_backend_api.py`) | **17/17 passing** (mocked speech/LLM/Supabase verification + unit/integration coverage of isolation, CAS, idempotency, tombstones, blank-env fallback defaults, PG paid fallback retry, UMA 5-turn coach, AMA loop, and model switching) |
| **Real human learner validation & cloud deployment** | Pending (benchmarks in `docs/benchmarks/` use synthetic Azure Neural TTS; cloud hosting is deferred while running local-first) |

## Model Allocation (Current Defaults)

All roles are independently configurable via `.env` and per-user `model_configs` without changing the memory schema.

| Role | Provider | Current Default Model | Access |
| --- | --- | --- | --- |
| **AMA** — Assessment Memory Agent | OpenRouter | `nvidia/nemotron-3.5-super-vl:free` | Scoped read; bounded inspect-then-decide loop; proposes assessment hypotheses |
| **UMA** — User Memory Agent | OpenAI direct | `gpt-5.4-mini-2026-03-17` | Scoped read; interprets replies, preferences, goals, and disputes |
| **FL** — Feedback Layer | OpenRouter | `nvidia/nemotron-3.5-super-vl:free` | Read-only feedback generation (`no_memory` comparison preserved) |
| **PG** — Passage Generator | OpenRouter | `nvidia/nemotron-3.5-lightning:free` | Read-only stateless adaptive passage generator |
| **Speech Assessment** | Microsoft Azure | Azure AI Speech Pronunciation Assessment | Read-only audio evaluation |
| **Memory Service** | Python + SQLite | SQLite WAL (`backend/voxtrace.db`) | Sole authoritative writer |

> **Note:** OpenRouter `:free` models can change availability or rate-limit upstream (`429`/`404`). Earlier experiments also tested `nvidia/nemotron-3-ultra-550b-a55b:free` and `google/gemma-4-*-it:free`; deterministic fallbacks keep the app functional when an upstream model is unavailable.

## Dependencies

### Backend (`backend/requirements.txt`, Python 3.11+ / 3.12)
- `fastapi>=0.115` — REST API server
- `uvicorn>=0.32` — ASGI server
- `pydantic>=2.7` — request/response validation
- `httpx>=0.27` — OpenAI, OpenRouter, and Supabase Auth HTTP client
- `azure-cognitiveservices-speech` — Azure Speech SDK & Pronunciation Assessment
- `python-dotenv` — `.env` credential loading
- `python-multipart>=0.0.12` — WAV audio upload handling
- Standard library `sqlite3` — local persistent learner memory (WAL mode + FKs)

### Frontend (`frontend/package.json`, Node.js 18+)
- `react` `^18.3.1` & `react-dom` `^18.3.1` — UI runtime
- `react-router-dom` `^7.1.5` — client-side routing
- `@supabase/supabase-js` `^2.121.0` — Supabase Auth client
- `motion` `^15.0.3` — UI animations
- **Dev/Build:** `vite` `^6.0.11`, `typescript` `^5.7.3`, `tailwindcss` `^3.4.17`, `@tailwindcss/forms` `^0.5.9`, `autoprefixer` `^10.4.20`, `postcss` `^8.4.49`, `@vitejs/plugin-react` `^4.3.4`

### External Services
- **Microsoft Azure AI Speech** (`AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`)
- **OpenRouter** (`OPENROUTER_API_KEY`) — serves `AMA`, `FL`, and `PG`
- **OpenAI API** (`OPENAI_API_KEY`) — serves `UMA`
- **Supabase Auth** (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, plus `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `frontend/.env.local`) — Auth only; database remains local SQLite

## Running Locally

```bash
# 1. Backend
pip install -r backend/requirements.txt
cp .env.example .env   # fill in your keys locally
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

# 2. Frontend (separate terminal)
cd frontend
npm install
cp .env.example .env.local   # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev -- --host 127.0.0.1 --port 5173
```

Then open `http://127.0.0.1:5173`. Run the automated backend test suite with:

```bash
python -X utf8 tests/test_backend_api.py
```

## Evaluation & Honesty Notes

- `tests/test_backend_api.py` runs deterministic mocked unit/integration tests covering memory isolation, revision conflicts, tombstones, blank-env defaults, idempotency, AMA grounding, UMA validation, Supabase JWT verification, and cross-provider model switching.
- `tests/test_scenarios_12lang.py` and `docs/benchmarks/` are **live synthetic-speech API benchmarks** (generated with Azure Neural TTS), **not** validation on real human learners.
- `tests/run_3user_simulation.py` runs multi-session synthetic simulations across 3 isolated users and 3 locales to test memory persistence, deletion, disputes, and cross-user isolation.

## Security Note

Keep real credentials (`AZURE_SPEECH_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `SUPABASE_ANON_KEY`) strictly in local `.env` / `frontend/.env.local` (both gitignored). Never commit real keys or `backend/*.db*` files, and never put a Supabase `service_role` key in the frontend.
