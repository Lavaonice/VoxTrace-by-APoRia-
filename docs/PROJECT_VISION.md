# Project Vision & Scope — v0.5

[Index](README.md) · [Architecture](ARCHITECTURE.md) · [Implementation](IMPLEMENTATION_PLAN.md)

## 1. Executive Summary

VoxTrace by APoRia is an adaptive read-aloud language practice system powered by a **model-independent, evidence-driven persistent learner memory**. Unlike single-session pronunciation scorers, it preserves meaningful learner knowledge over time and shares that authorized state across distinct AI roles and two independent LLM providers (**OpenAI direct** + **OpenRouter**).

The core contribution for **PS08 (LearningPanda National AI Agents Hackathon 2026)** is how knowledge is selected, represented, retrieved, updated, shared, disputed, and forgotten across agents, sessions, and models — demonstrated on real Azure AI Speech evidence rather than a generic chatbot.

### Implemented Learner Experience (`main` @ `397ceef`)
1. Sign in via **Supabase Auth** (or browse in isolated local demo mode as `"Learner"`).
2. Choose language, difficulty, topic, and length on `/practice`; **PG** generates an adaptive passage from committed memory (no hardcoded fallback).
3. Read aloud on `/assess` (16 kHz mono PCM WAV) for **Azure AI Speech** scoring + browser-only live cursor tracking.
4. Review scores, word-level accuracy, non-named-phoneme transparency, and personalized **FL** feedback on `/results`; retry the **exact same passage** or generate a new one.
5. Chat up to **5 turns** with **UMA** in `/ai-coach` (natural conversation with silent extraction of durable preferences, temporary goals, and disputes — no raw JSON or internal IDs shown) or reply directly to feedback.
6. Track trends on `/progress` (`All Languages` + practiced-language filter, `6H`/`24H`/`7D`/`15D` timeframes).
7. **AMA** runs asynchronously on session completion to inspect recurring word evidence (supporting + refuting) and update candidate hypotheses over the same shared SQLite profile.

## 2. PS08 Mapping (Current Implementation Status)

| PS08 Objective | VoxTrace Mechanism | Current Proof / Status |
| --- | --- | --- |
| Learn meaningful facts from conversation | `UMA` reply job + 5-turn `/api/v1/coach/chat` silent extraction | Implemented (`uma.py`); tested in `test_backend_api.py` (17/17) + live OpenAI smoke |
| Distinguish session state vs. durable facts | `fact_type`, `duration_kind`, `expires_at` (`as_of` clock) | Implemented (`service.py`); expiry tested with +8 day clock advance |
| Retain goals, preferences & history | Versioned SQLite WAL `language_profiles`, `user_facts`, `hypotheses`, `assessments` | Persists across backend restart (`test_persistence_across_restart`) |
| Retrieve useful memories | Deterministic SQL retrieval (`retrieve_evidence`, `find_recurring_word_patterns`, `build_compact_report`) | Implemented; formal precision@k/recall@k eval script still pending |
| Reconcile contradictions | Preference/goal supersession (`supersedes_fact_id`); AMA counter-evidence (`refute_evidence_ids`) | Implemented & tested |
| User control | Direct `PATCH`/`DELETE /me/memory/{locale}/items/{id}`, tombstones, invalidated-feedback redaction, `DELETE /me/account` | Implemented & tested (blocks stale replay & pre-deletion resurrection) |
| Authorized cross-agent sharing | `AMA` reads `UMA` goals, `UMA` reads `AMA` hypotheses, `FL` & `PG` read combined compact report | Implemented & trace-verified |
| Compact context | Full normalized current session + compact `shared-report/1` (last 10 assessments + active facts/hypotheses) | Implemented; live FL comparison in `docs/benchmarks/memory_vs_nomemory.md` |
| Model portability | Per-role `{ama,uma,fl,pg}_{provider,model}` allowlist over one SQLite schema | Mock-tested across OpenRouter & OpenAI (`test_model_switch_portability`); live two-model artifact still pending |

## 3. Where AI Belongs — and Where Deterministic Code Is Better

| Deterministic code | Reasoning / semantic model |
| --- | --- |
| Auth JWT verification, `(owner_id, locale)` scope, CAS revisions, tombstones | **FL** turns measurements + history into clear multilingual learner feedback |
| WAV validation, Azure SDK, `assessment/1` normalization, `difflib` alignment | **AMA** chooses which recurring word histories to inspect & proposes grounded candidates |
| Expiry timestamps, preference supersession, stats/counts, deletion cascade | **UMA** extracts context-sensitive facts/goals/disputes & coaches naturally (5 turns) |
| Reference scoring (no LLM acoustic re-scoring) | **PG** drafts adaptive read-aloud passages from goals/weaknesses |

## 4. Non-Goals & Priorities

- **Done (P0 core):** 12-locale Azure adapter/normalizer, 16-table SQLite WAL memory, AMA loop, UMA reply + 5-turn tutor, read-only FL (`no_memory` mode), stateless PG (paid fallback + `503`), Supabase Auth, React/Vite UI, 17/17 tests, live FL benchmark.
- **Immediate fixes / remaining P0–P1:** Azure `recognize_once_async()` >30s cutoff, PG short-passage adherence, `ALLOW_DEV_USER_HEADER` default, `localStorage` pref sync to SQLite, live model-switch artifact, provenance/revision UI, retrieval P/R evaluation script.
- **Post-hackathon (P2):** Cloud deployment (Postgres/RLS, HF Spaces, Cloudflare Pages/R2), JSON export/import, richer hypothesis lifecycle, optional local Qwen AMA VM, and ethics-approved human learner research (see [RESEARCH_ROADMAP.md](RESEARCH_ROADMAP.md)).
