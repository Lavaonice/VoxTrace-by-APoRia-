# VoxTrace by APoRia

Agentic AI-powered adaptive speech assessment with persistent, portable, and shared learner memory.

## Quick Links

- **[Developer Installation Guide](DEVELOPER_INSTALLATION_GUIDE.md)** — local setup, `.env` configuration, and running live API benchmarks
- **[Documentation Index (v0.4)](docs/README.md)** — dual-provider architecture (OpenAI + OpenRouter), AMA/UMA agents, read-only FL & PG, memory design, API contracts, security, and research roadmap
- **[Architecture Decision Log](docs/CHANGELOG.md)** — v0.4 dual-provider localhost sprint & Passage Generator decisions
- **[Evaluation & 12-Language Benchmarks](docs/EVALUATION.md)** — live Azure Speech synthetic benchmark results, CSV/JSON summaries, and PS08 evaluation plan
- **[Contributors](CONTRIBUTORS.md)** & **[AI Disclosure](AI_DISCLOSURE.md)**

## Current Status

| Component | Status |
| --- | --- |
| Azure Speech SDK adapter & `assessment/1` normalizer (`backend/speech/`) | Implemented (`centralindia`); 12-language synthetic benchmarks in `docs/benchmarks/` |
| Shared deterministic Memory Service (SQLite WAL + FKs) | Implemented; 9/9 automated mock/fallback PS08 tests passing |
| FastAPI backend (`backend/`) & AMA / UMA / FL roles | Implemented locally (not yet committed); live dual-provider OpenAI + OpenRouter adapter & **PG** service next |
| React + Vite frontend (`frontend/`) | Pulled from PR #2 (`dbdb177`) and verified on localhost (`:5173`); API integration pending |
| Automated unit/integration tests (`tests/test_backend_api.py`) | 9/9 passing with mocked speech & fallback LLM |
| Live dual-provider LLM smoke tests, browser WAV recording, and full localhost demo | Pending |
| Cloud deployment (HF Spaces / Supabase Auth / Cloudflare Pages / R2) | Deferred until localhost system is complete |

## Model Allocation (v0.4)

| Role | Provider | Model Preference | Access |
| --- | --- | --- | --- |
| **AMA** — Assessment Memory Agent | OpenRouter | Lightweight Qwen (validate live) | Scoped read; assessment proposals |
| **UMA** — User Memory Agent | OpenAI direct | `gpt-5.4-mini-2026-03-17` | Scoped read; user-fact proposals |
| **FL** — Feedback Layer | OpenRouter | Capable multilingual model | Read-only (`no_memory` mode preserved) |
| **PG** — Passage Generator | OpenRouter | Lightweight multilingual model | Read-only (stateless generator) |

## Security Note

Keep all real API keys (`AZURE_SPEECH_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`) strictly in your local `.env` file (see `.env.example`). Never commit `.env` or expose keys to the frontend.
