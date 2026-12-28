# Architecture Decision Log — v0.4

[Index](README.md)

## v0.4 — 27 December 2026 (Dual-Provider Localhost Sprint + Passage Generator)

Supersedes v0.3's OpenRouter-only model plan and postpones cloud deployment until the complete localhost system is demonstrated and verified.

| Area | v0.3 | v0.4 Decision | Rationale |
| --- | --- | --- | --- |
| LLM providers | OpenRouter for all roles | **Two providers:** OpenAI direct (**UMA**) + OpenRouter (**AMA**, **FL**, **PG**); no Groq or extra providers | Strong semantic reasoning for UMA + intentional cross-provider PS08 portability demo |
| Model defaults | TBD OpenRouter models | `AMA`: lightweight Qwen (OpenRouter), `UMA`: `gpt-5.4-mini-2026-03-17` (OpenAI direct), `FL`: capable multilingual (OpenRouter), `PG`: lightweight multilingual (OpenRouter) | Matches task complexity to model capability; all IDs remain independently configurable |
| Passage generation | Not separated | Added **PG — Passage Generator** (stateless, read-only LLM service; **not** an autonomous memory agent) | Generates adaptive reading passages from AMA weaknesses + UMA preferences/goals |
| Infrastructure | FastAPI + Postgres/Supabase target | **Localhost-first:** FastAPI + SQLite + React/Vite on localhost; defer Hugging Face Spaces, Supabase Auth, Cloudflare Pages, and R2 | Finish and verify the complete working loop before adding deployment complexity |
| Privacy (OpenAI) | Not specified | OpenAI data-sharing incentive permitted **only** for synthetic demo/eval traffic if org qualifies — never for real learner records without consent | Prevents accidental exposure of participant data |

---

## v0.3 — 26 December 2026 (Initial Multi-Role Architecture)

This log records the key architectural decisions adopted in **v0.3** and supersedes earlier draft plans. These entries describe design decisions, not completed implementation.

| Area | Earlier Draft | v0.3 Decision | Rationale |
| --- | --- | --- | --- |
| Role separation | Single combined memory/feedback/planning agent | Two memory agents (**AMA**, **UMA**) + one read-only **Feedback LLM (FL)** | Separates background evidence consolidation, reply extraction, and foreground learner feedback |
| Feedback generation | Agent-driven loop per response | Single fast **FL** call with full normalized current session + compact committed historical report | Keeps user-facing feedback fast while background memory updates asynchronously |
| Second agent scope | Exercise planner | **UMA** extracts preferences, goals, corrections, and disputes from natural-language learner replies | Directly addresses natural-language extraction and bidirectional inter-agent memory sharing (PS08) |
| Model hosting | Local Qwen on Azure VM before submission | **OpenRouter** hosted models first; 8 GiB Azure VM + Qwen evaluated later for AMA only | Avoids VM provisioning overhead and CPU tool-loop latency during the hackathon sprint |
| MVP scope | Durable multi-worker queue, 8-state hypothesis machine, full export/import, 12 custom UIs | Simple persisted task status, `candidate`/`invalidated` hypotheses, explicit fact update/expiry/delete | Matches remaining timeline while keeping core PS08 guarantees intact |
| Context strategy | Raw history vs. fixed small window | Full normalized current session for **FL**; compact report + bounded evidence retrieval for agents | Preserves session fidelity without loading unbounded historical JSON |
| Future research | Bundled alongside MVP scope | Isolated in [RESEARCH_ROADMAP.md](RESEARCH_ROADMAP.md) | Keeps unbuilt research clearly separated from hackathon deliverables |
| Demo length | Up to 2:50 | Target ~2:00 (official site lists 2–3 min; verify submission portal rules) | Conservative compliance |
| Evaluation artifacts | Unstructured test notes | Preserved synthetic Azure benchmark summaries & CSVs in `docs/benchmarks/` + planned memory test matrix | Keeps measured synthetic benchmarks distinct from planned PS08 tests |

## Definition of "Agent" in VoxTrace

Calling an LLM does not make a component an agent:
- **FL** is intentionally a single bounded, read-only generation call.
- **AMA** and **UMA** make bounded choices over allowlisted read/proposal tools (retrieve, compare, upsert, dispute, clarify, or no-op).
- Deterministic backend code handles authentication, statistics, schema/revision validation, and atomic commits.
- Both agents may share a provider or model, but run with distinct roles, permissions, and traces. Model portability is verified by running two different configured model IDs against the same unchanged memory snapshot.

## Evidence Integrity Rules

- User self-reports do not overwrite provider acoustic measurements.
- Generated feedback text is never stored as authoritative evidence.
- Aggregate scores are not treated as definitive phonetic diagnoses.
- Temporary goals expire automatically and do not overwrite unrelated durable preferences.
- Empty provider phoneme/syllable labels remain unnamed (`null`/empty), never fabricated.
