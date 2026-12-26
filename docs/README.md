# VoxTrace — engineering and research documentation

**Project:** VoxTrace by APoRia  
**Challenge:** LearningPanda National AI Agents Hackathon 2026 — PS08, Persistent and Portable Long-Term Memory for AI Agents  
**Revision:** v0.3 · 26 December 2026 (IST) · narrowed hackathon implementation + long-term architecture  
**Audience:** APoRia developers, reviewers and future research collaborators

> Start here. This revision supersedes the earlier single agent / local-Qwen-first implementation plan. It separates TWO actual memory-management agents from ONE foreground feedback LLM. We are prioritizing a demonstrable memory architecture, not a large deployment or a full research product.

## Agreed design in one minute

1. Azure Speech assesses recordings; deterministic backend code normalizes and stores provider evidence. It is not an AI agent's job to recalculate provider scores.
2. **Agent 1 — Assessment Memory Agent (AMA):** background collector/consolidator. Inspects current and older evidence, selects relevant observations, updates long-term patterns, investigates uncertainty, and proposes structured memory changes. Intended to scale independently.
3. **Feedback LLM (FL):** foreground communication model, distinct from both agents. Runs on the full **normalized current session evidence** (all relevant attempts, not raw audio or unbounded provider JSON) plus a compact, versioned historical learner report fetched from shared memory. Generates understandable, personalized feedback. It is a read-only LLM inference role, not an autonomous agent or memory writer. Fast hosted model with sufficient context and usable rate limits.
4. **Agent 2 — User Memory Agent (UMA):** processes the learner's natural-language response to their feedback. Reads the existing shared memory, extracts useful preferences, goals, corrections and other meaningful facts, resolves contradictions, distinguishes time-limited vs durable information, and proposes validated writes. It is NOT simply a feedback explainer.
5. Both agents read the same authorized user memory and contribute different evidence classes; the next feedback generation consumes the latest committed historical report. An LLM's text is not automatically a fact.

**Hackathon:** all model roles can run via OpenRouter, actual model IDs to be tested; one lightweight backend, persistent PostgreSQL, simple jobs/status and scoped memory tools. Do not require Azure VM provisioning or local Qwen before submission.

**Later:** independently scale feedback and background agents; evaluate an 8 GiB Azure VM with Qwen for AMA only; keep JNU/EFLU research as a future proposal.

| Role | Input | Output | Memory access |
|---|---|---|---|
| AMA | Current/old normalized assessment evidence + shared history | Evidence-backed pattern/observation proposals and compact report | Scoped read; assessment-domain proposals |
| FL | Full normalized current session + compact shared historical report | Human-readable tailored feedback, question or recommendation | Scoped read only; no write tools |
| UMA | User reply to feedback + relevant existing memory | Natural-language fact classification, corrections and preference/goal change proposals | Scoped read; user-statement-domain proposals |
| Memory service (deterministic) | Verified evidence and proposed mutations | One coherent shared memory snapshot with revision | Only service may commit; user rights priority |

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
