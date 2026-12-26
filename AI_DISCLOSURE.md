# AI Disclosure

This document records where and how AI tools and services are used in **APoRia VoxTrace**—both in the product itself and during development.

## Runtime AI Services

| Service | Purpose | Configuration |
| --- | --- | --- |
| Azure AI Speech (`azure-cognitiveservices-speech`) | Speech recognition / synthesis integration | `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` (loaded from local `.env`) |
| _Add other models/APIs here_ | _Purpose_ | _Env vars / config_ |

## Development Assistance

| Tool / Assistant | How It Was Used | Human Review |
| --- | --- | --- |
| _e.g., coding assistant name_ | Repository scaffolding, boilerplate setup, documentation drafts | Reviewed and verified by team members |

## Data & Privacy Notes

- Credentials are stored locally in `.env` (gitignored) and never committed.
- Document any audio, transcript, or memory retention policies in [docs/MEMORY_DESIGN.md](docs/MEMORY_DESIGN.md).
