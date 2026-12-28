# VoxTrace — engineering and research documentation

**Project:** VoxTrace by APoRia  
**Challenge:** LearningPanda National AI Agents Hackathon 2026 — PS08, Persistent and Portable Long-Term Memory for AI Agents  
**Revision:** v0.4 · 27 December 2026 (IST) · dual-provider localhost sprint (OpenAI + OpenRouter) + Passage Generator (PG)
**Audience:** APoRia developers, reviewers and future research collaborators

> **v0.4 update:** Cloud deployment is postponed until the full localhost system is integrated and demonstrated. VoxTrace now uses **two LLM providers** (**OpenAI direct** for **UMA** `gpt-5.4-mini-2026-03-17`; **OpenRouter** for **AMA**, **FL**, and the new stateless **PG — Passage Generator**) over the same deterministic sole-writer SQLite memory service. See [CHANGELOG.md](CHANGELOG.md).

## Agreed design in one minute

1. Azure Speech assesses recordings; deterministic backend code normalizes and stores provider evidence. It is not an AI agent's job to recalculate provider scores.
2. **Agent 1 — Assessment Memory Agent (AMA · OpenRouter, lightweight Qwen):** background collector/consolidator. Inspects current and older evidence, selects relevant observations, updates long-term patterns, investigates uncertainty, and proposes structured memory changes.
3. **Feedback LLM (FL · OpenRouter, capable multilingual model):** foreground read-only communication role. Runs on the full **normalized current session evidence** plus the compact committed historical learner report (preserving `no_memory` comparison mode).
4. **Agent 2 — User Memory Agent (UMA · OpenAI direct, `gpt-5.4-mini-2026-03-17`):** processes the learner's natural-language response to feedback. Reads shared memory, extracts durable preferences, temporary goals, corrections, contradictions, and disputes, and proposes validated writes.
5. **Passage Generator (PG · OpenRouter, lightweight multilingual model):** stateless read-only content-generation service (not an autonomous memory agent). Generates adaptive reading passages from target language/difficulty, AMA weaknesses, UMA preferences/goals, committed memory, and requested length.
6. Both agents read the same authorized user memory and contribute different evidence classes; FL and PG consume committed memory in read-only mode. An LLM's text is not automatically a fact.

**Localhost sprint (v0.4):** FastAPI + SQLite WAL + React/Vite frontend on localhost. Do not implement cloud deployment, PostgreSQL migration, Redis, GPU hosting, self-hosted models, or distributed workers yet.

**Later:** evaluate deployment via Hugging Face Spaces, Supabase Auth, Cloudflare Pages, and Cloudflare R2; optionally benchmark local Qwen for AMA; keep JNU/EFLU research as a future proposal.

| Role | Provider | Input | Output | Memory access |
|---|---|---|---|---|
| AMA | OpenRouter (lightweight Qwen) | Current/old normalized assessment evidence + shared history | Evidence-backed pattern/observation proposals | Scoped read; assessment-domain proposals |
| UMA | OpenAI direct (`gpt-5.4-mini-2026-03-17`) | User reply to feedback + relevant existing memory | Fact classification, corrections, preferences/goals, disputes | Scoped read; user-statement-domain proposals |
| FL | OpenRouter (capable multilingual) | Full normalized current session + compact shared historical report | Human-readable tailored feedback (supports `no_memory` mode) | Scoped read only; no write tools |
| PG | OpenRouter (lightweight multilingual) | Target locale/difficulty/length + committed report (AMA + UMA) | Adaptive reading passage | Scoped read only; no write tools |
| Memory service (deterministic) | Local Python + SQLite WAL | Verified evidence and proposed mutations | One coherent shared memory snapshot with revision | Only service may commit; user rights priority |

## Read in this order

| File | Purpose | Audience |
|---|---|---|
| [PROJECT_VISION.md](PROJECT_VISION.md) | PS08 alignment and scope | Everyone |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Three roles, flows, isolation, current vs future | Everyone |
| [AGENT_DESIGN.md](AGENT_DESIGN.md) | Two agents, separate feedback LLM, tools and model selection | AI/backend |
| [MEMORY_DESIGN.md](MEMORY_DESIGN.md) | Shared model-independent memory, classification and updates | AI/backend |
| [API_AND_DATA_CONTRACTS.md](API_AND_DATA_CONTRACTS.md) | Proposed routes, schemas, job states and correction flow | Backend/frontend |
| [SPEECH_ASSESSMENT.md](SPEECH_ASSESSMENT.md) | Azure JSON and locale capability matrix | Speech/backend/frontend |
| [EVALUATION.md](EVALUATION.md) | All 12-language benchmarks and tests for the revised design | Everyone |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Hosted-first plan, rate limits, costs, 8 GiB VM later | Deployment owner |
| [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) | Ownership, roles, deletion and consent | Everyone |
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | Deadline, smallest working slice, team tasks and demo | Everyone |
| [RESEARCH_ROADMAP.md](RESEARCH_ROADMAP.md) | JNU/EFLU future research, not submission requirement | Researchers |
| [SOURCES.md](SOURCES.md) | Evidence and technical references | Reviewers |
| [CHANGELOG.md](CHANGELOG.md) | v0.3 decision log and changes prompted by review | Everyone |
| [benchmarks/](benchmarks/) | Three original CSV transcriptions, unchanged | QA |

## Status (do not present design as implementation)

| Work item | Status |
|---|---|
| Azure Speech S0, Central India | Reported live on synthetic inputs |
| 12-locale synthetic assessment/regression tests | Verified live runs; scripts in `tests/`, compact summaries & CSVs in `docs/benchmarks/` (raw per-locale JSONs gitignored) |
| Real microphone performance and phonetic diagnosis | Not yet validated |
| Two memory agents, feedback LLM, shared memory, user reply loop | Agreed proposed architecture; implementation not verified |
| Actual model switching, edit/delete, restart, isolation and retrieval metrics | Must be implemented and tested; previous reports listed some as missing |
| OpenRouter funded-account quota | Public docs checked; user's actual account not independently inspected |
| Azure VM and local Qwen | Future optional deployment; no creation or inference benchmark confirmed |
| JNU/EFLU pilot | Future proposal, not approval or active study |

**Status labels:** Reported live test = supplied results, not independently rerun; Proposed MVP = implementation/acceptance criteria, not claim of completion; Later research = optional post-hackathon work; Experimental locale = observed response but not proven support.

## How to use this folder

This v0.3 documentation suite lives directly in `docs/`. Keep real learner audio, identifiers, credentials, and private messages out of public GitHub.
