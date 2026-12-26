# VoxTrace by APoRia

Agentic AI-powered adaptive speech assessment with persistent and portable learner memory.

## Quick Links

- **[Developer Installation Guide](DEVELOPER_INSTALLATION_GUIDE.md)** — local setup, `.env` configuration, and running tests
- **[Evaluation & 12-Language Benchmarks](docs/EVALUATION.md)** — live Azure Speech synthetic test results and known limitations
- **[Architecture](docs/ARCHITECTURE.md)** — system architecture notes
- **[Memory Design](docs/MEMORY_DESIGN.md)** — persistent learner memory design notes
- **[Contributors](CONTRIBUTORS.md)** & **[AI Disclosure](AI_DISCLOSURE.md)**

## Current Status

| Component | Status |
| --- | --- |
| Azure Speech SDK config (`backend/speech_config.py`) | Implemented (`centralindia`) |
| 12-language synthetic capability & scenario tests (`tests/`) | Completed and saved locally |
| Real microphone testing | Scripts ready; human runs pending |
| Learner memory service, AI agents, and frontend | Not yet implemented |

## Security Note

Keep all credentials in a local `.env` file (see `.env.example`). Never commit `.env` or real API keys to Git.
