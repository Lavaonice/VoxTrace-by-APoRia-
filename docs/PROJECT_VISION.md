# Project vision and scope — v0.3

[Index](README.md) · [Architecture](ARCHITECTURE.md) · [Implementation](IMPLEMENTATION_PLAN.md)

## 1. Executive summary

VoxTrace is an adaptive read-aloud language practice system powered by a model-independent, evidence-driven persistent learner memory. Unlike single-session scoring systems, it preserves meaningful information about a learner over time and shares that authorized information between distinct AI roles. Two memory agents build a common understanding from different inputs: assessed speech evidence, and the user's own natural-language statements. A fast feedback LLM consumes current session results and past memory to communicate useful, understandable feedback.

The intellectual contribution for PS08 is how knowledge is selected, represented, retrieved, updated, shared and forgotten across agents, sessions and providers. Pronunciation practice is an authentic application with measured evidence, learning goals and natural feedback messages. It should demonstrate more than just an LLM rephrasing Azure scores.

### The learner experience

A learner selects a target language, reads several assigned sentences or a passage, receives feedback from Azure-derived measurements and a fast LLM that also sees the stored learner report. They then respond in their own words: for example, "Explain the mistakes in Hindi from now on, and focus on fluency this week. I still want challenging Korean passages." Agent 2 extracts and updates the relevant goal/preference while respecting existing history, and Agent 1 continues to collect and consolidate future speech evidence. A later feedback request — perhaps through another underlying model — uses these same authorized memories. No need for an open-ended chatbot.

A student may say "I don't think final consonants are my difficulty." The User Memory Agent records the dispute or requests confirmation of a correction. It must not delete actual provider scores simply because a learner disagrees. The Assessment Memory Agent can examine new evidence and revise a candidate hypothesis. Word-level recurring patterns and actual phonetic observations are different.

## 2. PS08 mapping

The organizer's official PS08 expected capabilities were checked against the public hackathon page. The following mapping is our proposed implementation; it is NOT a claim of organizer approval or completed functionality.

| Objective | Mechanism in revised VoxTrace | Proof to demonstrate |
|---|---|---|
| Learn meaningful facts from conversation | UMA parses natural-language reply to personalized feedback; identifies user-stated goal/preference/correction | Send real message; show stored extracted items with source and scope |
| Distinguish session state and durable facts | Fact type/duration; discard incidental info or mark expiry | "For this week" expires; permanent preference survives |
| Retain user goals, preferences, history | Versioned shared profile with statement and assessment domains | Return to profile after closing/restarting app; see prior memory |
| Retrieve useful memories | Scoped exact/feature/recency and compact historical report | Show relevant old record and latest user preference included in feedback |
| Reconcile contradictions | UMA handles preference conflicts; AMA handles evidence contradictions; service enforces ownership/provenance | User changes explanation language; new value replaces previous active preference, preserves appropriate history |
| User control | Inspect, correct, invalidate and actually delete selected items; fence stale writes | Delete a fact; check absence in subsequent feedback/retrieval |
| Authorized sharing across agents | Both agents read and propose updates to one model-neutral memory service with bounded permissions | AMA's speech pattern is read by UMA; UMA's new goal is read by AMA; FL consumes combined report |
| Compact context | Full normalized current session + compressed/retrieved past evidence for FL; bounded slices for agents | Compare historical prompt bytes/tokens with naive raw history; show old evidence still retrievable |

Actual model-switch portability requires running two model IDs on a valid snapshot rather than simply displaying a dropdown. Sharing between distinct agent roles matters even when the same provider is used.

## 3. Where AI belongs — and where code is better

| Deterministic code | Reasoning/semantic model |
|---|---|
| Audio validation, Azure SDK, parsing missing/optional fields | FL explains measurements understandable to the learner |
| SQL queries, scope enforcement, counts/means/trends and comparison | AMA chooses evidence to investigate, proposes hypotheses and assesses uncertainty |
| Known expiry, conflict/version checks, authorization, record writes | UMA extracts context-sensitive facts, changes and contradictions from text |
| Delete/invalidate, recompute aggregates, test runner | Agent proposes which action to call based on ambiguity |
| Reference read-aloud scoring | No LLM acoustic re-scoring |

There is nothing wrong with reliable classification functions; do not artificially automate a deterministic database command through an LLM. An actual agent demonstrates bounded tool choices or meaningful branching based on goal/evidence, not merely a fixed response. FL is deliberately not such an agent.

## 4. Non-goals and priorities

**P0:** English + Korean demo (or one if real mic integration needs simplification); shared API parser retains other tested locales where valid. Persist assessments; two agents with meaningful bounded read/proposal choices; FL with current session + history; accept natural user response; update goal/preference; another session uses updated report; show correction/deletion, scoped sharing, provider switch if actually working and no-memory comparison. Use hosted models; judge real memory quality not count of models.

**P1:** improve UI, more languages, validated export/import, rich lifecycle, sustained queues, larger concurrency, deeper tests, better phonetic hypotheses and adaptive exercise library.

**P2:** post-hackathon research with consenting adults and experts; Azure self-hosting, calibration, custom acoustic models, longitudinal evaluation, potentially a research paper.

Avoid building a whole chatbot, continuously training model weights, extra agents, all specialized UI variants, unsupported full phonetic diagnosis, or a whole multi-service cloud infrastructure for the deadline.

## 5. Design principles

1. Provider observations, user statements and inferred hypotheses are separate types, with source.
2. No generated feedback-as-fact loop. Only validated proposals are committed to memory.
3. Learner owns and can modify/delete authorized data; deletion and consent override stale jobs.
4. Two agent roles plus one read-only FL share committed, scoped state; each role can be switched separately.
5. Feedback should be quick; background memory can lag without hiding staleness.
6. Full normalized current session is useful for explanation; historical context is compact and retrievable, not all raw JSON.
7. No false claims about unlabeled phoneme scores. Independent expertise needed for validated sound-level inference.
8. Synthetic benchmarks demonstrate integration and controlled input behavior, not human learning efficacy.
9. Architecture scales by separating the foreground and two background workloads; do not overengineer before measuring.
10. Research goals and implementation status are explicit. See [Research roadmap](RESEARCH_ROADMAP.md).
