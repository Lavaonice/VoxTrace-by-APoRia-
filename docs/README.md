# VoxTrace — Engineering & Research Documentation

**Project:** VoxTrace by APoRia  
**Challenge:** LearningPanda National AI Agents Hackathon 2026 — PS08, Persistent and Portable Long-Term Memory for AI Agents  
**Revision:** v0.5 · 29 December 2026 (IST) · Code-verified audit against `main` (`397ceef`)  
**Audience:** APoRia developers, hackathon reviewers, and future research collaborators

> **v0.5 code-audit note:** This documentation suite has been audited line-by-line against the actual codebase (`backend/`, `frontend/src/`, `tests/`, `.env.example`) at commit `397ceef`. It replaces earlier v0.3/v0.4 "proposed architecture" wording with what is **actually implemented**, **tested**, **known to have active bugs**, and **still pending**. No application code was changed during this audit.

## Implemented System in One Minute

VoxTrace runs **local-first**: a React + Vite + TypeScript frontend (`http://127.0.0.1:5173`) calls a FastAPI backend (`http://127.0.0.1:8000`) backed by Azure AI Speech (`centralindia`), **OpenRouter**, **OpenAI direct**, **Supabase Auth** (JWT verification only), and a deterministic sole-writer **SQLite WAL** database (`backend/voxtrace.db`, 16 tables).

| Role / Component | File | Provider / Current Default (`backend/config.py`) | Memory Access |
| --- | --- | --- | --- |
| **Speech Assessment** | `backend/speech/azure_adapter.py`, `normalizer.py`, `locales.py` | Microsoft Azure AI Speech (`centralindia`, `HundredMark`, `Phoneme`, `enable_miscue=True`, default SAPI alphabet) | Read-only audio evaluation; deterministic normalizer persists `assessment/1` + `evidence_units` |
| **AMA** — Assessment Memory Agent | `backend/agents/ama.py` | OpenRouter · `nvidia/nemotron-3.5-super-vl:free` | Bounded inspect-then-decide loop (`max_steps=6`, `get_history` / `get_hypothesis`); commits `candidate` hypotheses via `MemoryService` |
| **UMA** — User Memory Agent | `backend/agents/uma.py` | OpenAI direct · `gpt-5.4-mini-2026-03-17` | Post-feedback reply job (`run_user_memory_agent`) + 5-turn live AI Tutor (`POST /api/v1/coach/chat`, `run_uma_coach_turn`) with silent canonical memory extraction |
| **FL** — Feedback Layer | `backend/agents/fl.py` | OpenRouter · `nvidia/nemotron-3.5-super-vl:free` | Strictly read-only; receives full normalized current session + compact committed historical report (`no_memory` comparison supported) |
| **PG** — Passage Generator | `backend/agents/pg.py` | OpenRouter · `nvidia/nemotron-3.5-lightning:free` (paid retry: `google/gemma-4-26b-a4b-it`) | Strictly read-only stateless generator; **no hardcoded passage fallback** (returns HTTP `503` if both primary & paid fallback fail) |
| **Memory Service** | `backend/memory/service.py`, `retrieval.py` | Local Python + SQLite WAL (`backend/db/database.py`) | Sole authoritative writer: `(owner_id, locale)` isolation, CAS revisions, expiry (`as_of`), tombstone fencing, deletion cascade |
| **Auth** | `backend/api/auth.py`, `frontend/src/context/AuthContext.tsx` | Supabase Auth (`GET {SUPABASE_URL}/auth/v1/user`, 60s SHA-256 cache) + optional `DEMO_API_TOKENS` / dev `X-User-Id` | Server-derived `owner_id`; learner memory stays in local SQLite |

## Read in This Order

| File | Purpose |
| --- | --- |
| [PROJECT_VISION.md](PROJECT_VISION.md) | PS08 mapping, design principles, and non-goals |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Implemented data flow, 16-table SQLite schema, frontend routes, and actual repo layout |
| [AGENT_DESIGN.md](AGENT_DESIGN.md) | Exact implementation details of AMA, UMA (reply + 5-turn tutor), FL, and PG |
| [MEMORY_DESIGN.md](MEMORY_DESIGN.md) | Implemented memory tables, sole-writer CAS, tombstone fencing, retrieval, and known gaps |
| [API_AND_DATA_CONTRACTS.md](API_AND_DATA_CONTRACTS.md) | All 19 implemented endpoints, exact schemas, `JobRunner` states, and unimplemented routes |
| [SPEECH_ASSESSMENT.md](SPEECH_ASSESSMENT.md) | Azure adapter, normalizer contract, 12-locale matrix, and the `recognize_once_async()` ~30s truncation issue |
| [EVALUATION.md](EVALUATION.md) | 12-language synthetic Azure benchmarks, live FL `memory_vs_nomemory` benchmark, 17/17 backend tests, 3-user sim, and open eval gaps |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Exact `.env` / `frontend/.env.example` vars, localhost startup, upstream model notes, and deferred cloud plan |
| [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) | Implemented auth/isolation/deletion controls, open security gaps (`ALLOW_DEV_USER_HEADER`, etc.), and research ethics |
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | Verified vs. pending acceptance checklist and remaining P0/P1 priorities |
| [RESEARCH_ROADMAP.md](RESEARCH_ROADMAP.md) | Post-hackathon longitudinal multilingual research plan (not submission requirement) |
| [SOURCES.md](SOURCES.md) | Repository artifacts and technical references |
| [CHANGELOG.md](CHANGELOG.md) | Design & implementation log from v0.3 through v0.5 (`397ceef`) |
| [benchmarks/](benchmarks/) | Compact CSV/JSON benchmark outputs (Azure 12-language + FL `memory_vs_nomemory`) |

## Honest Implementation & Verification Status (`main` @ `397ceef`)

| Work item | Status | Verified evidence / caveat |
| --- | --- | --- |
| Azure Speech S0 (`centralindia`) continuous adapter & normalizer | **Implemented & unit-tested** | Uses `start_continuous_recognition_async()` (`azure-continuous/1`) + `aggregation.py` + `alignment.py` across **14 locales** (`en-US`, `en-GB`, `en-IN` + 11 others) |
| 12-locale synthetic Azure benchmarks | **Verified live (synthetic TTS)** | Summaries & CSVs in [benchmarks/](benchmarks/); not real human learner audio |
| Deterministic SQLite WAL Memory Service (16 tables) | **Implemented & unit/integration tested** | Sole writer, CAS, expiry, preference supersession, tombstone fencing against stale jobs **and** pre-deletion evidence resurrection |
| AMA bounded inspect-then-decide loop | **Implemented & mocked-tested** | `run_ama_loop` enforces `get_history` inspection before citing evidence IDs; live runs observed in local DB & `tests/sim_outputs/` |
| UMA post-feedback reply + 5-turn AI Tutor | **Implemented & live-tested** | Both check `AND invalidated = 0`; `/api/v1/coach/chat` enforces `UMA_COACH_MAX_TURNS = 5`, silent extraction, `503` on LLM error |
| FL read-only feedback + `no_memory` mode | **Implemented & live-benchmarked** | 6-call live OpenRouter benchmark in [benchmarks/memory_vs_nomemory.md](benchmarks/memory_vs_nomemory.md) |
| PG stateless passage generator | **Implemented (upgraded v0.6)** | `target_length_words` `[6, 200]` (`Short=24 / Medium=55 / Long=95`), `max_tokens=1200`, length/repetition check + single paid fallback retry → HTTP `503`; no hardcoded passages |
| Supabase Auth JWT verification | **Implemented & mocked-tested** | Verified via `/auth/v1/user` with 60s SHA-256 cache; dev `X-User-Id` header still defaults `ALLOW_DEV_USER_HEADER=true` |
| React + Vite frontend (11 routes) | **Implemented (`tsc --noEmit` clean)** | Per-user cache isolation for assessments & AI Coach chats; `localStorage` practice/onboarding prefs are **not** yet user-scoped or synced to SQLite |
| Automated backend test suites | **28/28 passing** | `test_backend_api.py` (**17/17**) + `test_continuous_assessment.py` (**11/11**) |
| 3-user synthetic simulation | **Run completed (`all_isolated: True`)** | `tests/run_3user_simulation.py` (402.7s across `en-US`, `ko-KR`, `es-ES`) |
| Reproducible live model-switch artifact, retrieval P/R eval, human mic validation, cloud deploy | **Pending** | Not yet implemented or run |

> **Keep out of Git:** real `.env`, `frontend/.env.local`, `backend/*.db*`, real learner audio, and raw gitignored benchmark outputs.
