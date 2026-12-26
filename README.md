# VoxTrace by APoRia

Agentic AI-powered adaptive speech assessment with persistent and portable learner memory.

## Quick Links

- **[Developer Installation Guide](DEVELOPER_INSTALLATION_GUIDE.md)** — local setup, `.env` configuration, and running live API benchmarks
- **[Documentation Index (v0.3)](docs/README.md)** — full architecture, agent design, memory design, API contracts, deployment, security, and research roadmap
- **[Evaluation & 12-Language Benchmarks](docs/EVALUATION.md)** — live Azure Speech synthetic benchmark results, CSV/JSON summaries, and PS08 evaluation plan
- **[Implementation Plan](docs/IMPLEMENTATION_PLAN.md)** — hackathon MVP scope, parallel workstreams, and demo checklist
- **[Contributors](CONTRIBUTORS.md)** & **[AI Disclosure](AI_DISCLOSURE.md)**

## Current Status

| Component | Status |
| --- | --- |
| Azure Speech SDK config (`backend/speech_config.py`) | Implemented (`centralindia`) |
| 12-language live API benchmark scripts (`tests/`) | Exploratory synthetic benchmarks (not automated pass/fail unit tests); compact summaries & CSVs in `docs/benchmarks/` |
| v0.3 architecture & PS08 documentation (`docs/`) | Committed |
| Real microphone validation | Scripts ready; human runs pending |
| Automated unit/integration tests | Not yet implemented |
| Two memory agents (AMA/UMA), Feedback LLM (FL), shared DB, and frontend | Designed in `docs/`; not yet implemented |

## Security Note

Keep all credentials in a local `.env` file (see `.env.example`). Never commit `.env` or real API keys to Git.
