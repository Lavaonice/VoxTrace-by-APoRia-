# Memory Design

Design notes for how **APoRia VoxTrace** stores, retrieves, updates, and expires conversational or trace memory.

## Goals

- Define what information should persist across turns vs. stay ephemeral within a session.
- Keep storage transparent, inspectable, and privacy-respecting.

## Memory Tiers

| Tier | Scope | Retention | Storage | Status |
| --- | --- | --- | --- | --- |
| Working / Turn Buffer | Current utterance / active turn | Ephemeral | In-memory | TBD |
| Session Memory | Single conversation session | Session duration | TBD | TBD |
| Long-Term Memory | Across sessions | Configurable / user-controlled | TBD | TBD |

## Schema & Data Lifecycle

- **Stored fields:** _TBD_
- **Retrieval strategy:** _TBD (e.g., recency, keyword, semantic search)_
- **Update / deduplication rules:** _TBD_
- **Deletion / expiration policy:** _TBD_

## Privacy & Security

- Do not store API keys, credentials, or unintended raw audio in memory stores.
- Document any PII handling or retention limits here before production use.
