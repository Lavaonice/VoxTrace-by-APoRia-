# Architecture

## Overview

High-level architecture for **APoRia VoxTrace**. Update this document as components are implemented.

## Components

| Component | Path | Responsibility | Status |
| --- | --- | --- | --- |
| Frontend | `frontend/` | User interface and audio interaction layer | Placeholder |
| Backend | `backend/` | API, speech pipeline, and service orchestration | Initial Azure Speech config (`backend/speech_config.py`) |
| Tests | `tests/` | Unit, integration, and evaluation tests | Placeholder |
| Docs | `docs/` | Architecture, memory design, and evaluation notes | Initialized |

## Current Data Flow

```mermaid
flowchart LR
    U[User] --> F["frontend/ (TBD)"]
    F --> B["backend/ (TBD)"]
    B --> S["Azure AI Speech (SpeechConfig)"]
```

## Configuration & Secrets

- Runtime secrets are loaded from the root `.env` file via `python-dotenv` (see `backend/speech_config.py`).
- `.env.example` documents required environment variables without secret values.

## Open Decisions

- Frontend framework and transport protocol (HTTP/WebSocket)
- Backend API framework and audio streaming format
- Storage backend for session and long-term memory (see [MEMORY_DESIGN.md](MEMORY_DESIGN.md))
