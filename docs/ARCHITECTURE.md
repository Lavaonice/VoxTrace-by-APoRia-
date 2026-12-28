# System architecture — v0.4

[Index](README.md) · [Agent design](AGENT_DESIGN.md) · [Memory](MEMORY_DESIGN.md) · [API contracts](API_AND_DATA_CONTRACTS.md)

> **v0.4 update (27 December 2026):** Cloud deployment is postponed — the immediate target is a complete, working **localhost** system (React/Vite + FastAPI + SQLite WAL). Model routing now uses **two LLM providers** (**OpenAI direct** for UMA; **OpenRouter** for AMA, FL, and the new stateless **PG — Passage Generator**). No Groq or extra providers. Deferred cloud candidates: Hugging Face Spaces, Supabase Auth, Cloudflare Pages, and Cloudflare R2.

## 1. Adopted logical roles and deployment decisions

| Module | Provider / Baseline (v0.4) | Responsibilities |
|---|---|---|
| Web frontend | React + Vite + TypeScript (`localhost:5173`) | Landing, auth UI, reading practice, browser WAV recording, scores, feedback, reply, adaptive passages, memory panel |
| FastAPI backend | Python (`localhost:8000`) | Auth scoping, validation, passage binding, assessment orchestration, multi-provider LLM adapter, job status |
| Speech provider | Microsoft Azure Speech S0 (`centralindia`) | Scripted pronunciation assessment and provider evidence |
| Deterministic normalizer | Python | Optional fields, timings, coverage flags, `null` vs `0`, transcript alignment candidates |
| Shared durable memory | SQLite (WAL mode + foreign keys) for localhost MVP | Same learner data, revisions, tombstones, and provenance across roles and providers (Postgres deferred) |
| **AMA** (Agent 1) | **OpenRouter** · lightweight Qwen (ID validated live) | Background assessment observations, recurring patterns, counter-evidence, memory mutation proposals |
| **UMA** (Agent 2) | **OpenAI direct** · `gpt-5.4-mini-2026-03-17` | Natural learner reply → scoped memory lookup, preferences, goals, corrections, contradictions, disputes |
| **FL** (read-only) | **OpenRouter** · capable multilingual model | Full normalized current session + compact committed report → personalized feedback (`no_memory` mode preserved) |
| **PG** (read-only) | **OpenRouter** · lightweight multilingual model | Stateless adaptive reading passage generator from target language/difficulty/length + committed AMA/UMA memory |
| Memory service | Deterministic sole-writer repository | Scope, evidence validation, revision CAS, preference supersession, goal expiry, deletion, stale-job fencing |
| Job execution | Persisted `agent_jobs` table + bounded executor | Idempotency and status tracking (Redis/distributed workers deferred) |
| Deferred infrastructure | HF Spaces, Supabase Auth, Cloudflare Pages, R2, local Qwen | Post-localhost evaluation only |

Three things this proves for PS08:
1. **Cross-agent memory sharing:** AMA (evidence) and UMA (conversation) read/propose over the same scoped memory.
2. **Cross-provider portability:** OpenRouter Qwen (AMA), OpenAI GPT-5.4 Mini (UMA), and OpenRouter FL/PG all operate on one provider-neutral snapshot — switching models never erases or invalidates learner memory.
3. **Read/write separation:** only the deterministic Memory Service commits; FL and PG are strictly read-only.

### Logical flow (including PG)

```mermaid
flowchart TD
    U[Learner browser] -->|WAV audio| A[FastAPI]
    A --> S[Azure Speech]
    S --> N[Normalizer]
    N --> D[(SQLite WAL: Shared Memory)]
    A -->|Session + prior report| F["FL · OpenRouter (read-only)"]
    F -->|Feedback| U
    A -->|Locale + length + committed report| P["PG · OpenRouter (read-only)"]
    P -->|Adaptive passage| U
    U -->|Natural-language reply| A
    A -->|Assessment job| AM["AMA · OpenRouter Qwen"]
    A -->|Reply job| UM["UMA · OpenAI GPT-5.4 Mini"]
    AM -->|Scoped read/proposal| M[Memory Service]
    UM -->|Scoped read/proposal| M
    M --> D
    D -->|Latest committed report| F
    D -->|Latest committed report| P
```

## 1B. Earlier v0.3 reference notes

| Module | Baseline | Responsibilities |
|---|---|---|
| Web frontend | Existing framework or compact web UI | Sign in, read, mic, results, session feedback, reply, memory inspection/edit |
| FastAPI backend | Python | Auth, validation, reference passage, assessment orchestration, model adapters, bounded status |
| Speech provider | Existing Azure Speech S0 Central India | Scripted assessment and provider evidence |
| Deterministic normalizer | Python | Optional fields, timings, word/phoneme/feature capability, quality and provenance |
| Shared durable memory | PostgreSQL/Supabase | Same learner data and revisions across roles and sessions |
| AMA | Hosted reasoning/extraction model via OpenRouter initially | Background assessment observations, trend investigation, evidence-linked pattern updates |
| FL | Fast hosted text model via OpenRouter | Full normalized current session + compact past report -> learner-friendly feedback; read-only |
| UMA | Hosted extraction/reasoning model via OpenRouter initially | Natural learner reply -> scoped memory lookup, factual preference/goal/correction proposals |
| Memory service | Deterministic API/repository | Scope, evidence validation, mutation policy, transaction, revision and report |
| Job execution | Minimal persisted tasks, one background executor for MVP | Bounded work, idempotency and status; durable leases/retry later if necessary |
| Optional future infrastructure | 8 GiB Azure CPU VM + Ollama/Qwen candidate | Independently host AMA; FL may stay hosted; other backends interchangeable |

Three logical roles need not be three processes or even different model providers. A single API service and worker can orchestrate all roles via model adapters. SQLite may be useful for local prototypes only if persistence and isolation are honestly tested, but PostgreSQL is the proposed shared persistent service for demo/scale. Don't redesign existing working features just to match hypothetical folder structure.

## 2. Logical architecture

```mermaid
flowchart TD
    U[Authenticated learner browser] -->|Reference and audio| A[FastAPI]
    A --> S[Azure Speech assessment]
    S --> N[Deterministic normalization]
    N --> D[(Shared PostgreSQL evidence and learner memory)]
    N -->|Immediate metrics| A
    A --> U
    A -->|Completed session snapshot| F[Feedback LLM - fast read only]
    D -->|Compact previous learner report| F
    F -->|Personalized result| A
    U -->|Natural language reply to feedback| A
    A -->|Assessment job| AM[Agent 1 AMA]
    A -->|Reply job and response reference| UM[Agent 2 UMA]
    AM -->|Scoped retrieval| M[Memory service]
    UM -->|Scoped retrieval| M
    M --> D
    AM -->|Evidence observation proposal| V[Validate and atomic commit]
    UM -->|User fact goal correction proposal| V
    V --> D
    D -->|New committed report for next feedback| F
```

No direct model database credentials, raw SQL, arbitrary shell or web access. Backend injects authenticated scope and role permissions, not model-supplied identities. The diagram represents data flow, not unbounded cycles.

## 3. User-visible sequence: current session feedback and reply

```mermaid
sequenceDiagram
    participant U as Learner
    participant A as API
    participant S as Azure
    participant D as Memory service and DB
    participant F as Feedback LLM
    participant M as Assessment agent AMA
    participant R as User agent UMA
    U->>A: Authenticate and create session
    A->>D: Create owned locale session
    loop Each reading attempt
      U->>A: Audio, passage version, idempotency key
      A->>S: Validated audio and known reference
      S-->>A: Provider result
      A->>D: Normalize and commit evidence
      A-->>U: Immediate scores and supported labels
    end
    U->>A: Complete session and request feedback
    A->>D: Freeze normalized current session and read prior report
    par Foreground
      A->>F: Full normalized session and compact historical report
      F-->>A: Understandable personalized feedback
      A-->>U: Feedback with report revision
    and Background
      A->>M: Assessment job referencing snapshot
      M->>D: Read relevant history, including counter-evidence
      M->>D: Propose evidence-backed changes; validate and commit
    end
    U->>A: Reply to specific feedback, new goals or correction
    A->>D: Store scoped message event and task status
    A->>R: Reply + feedback references + current relevant history
    R->>D: Read current revision and resolve facts/contradictions
    R->>D: Propose user-memory change; validate and commit
    A-->>U: Update confirmed or clarification required
    U->>A: New session / regenerate feedback if desired
    A->>D: Read latest committed report
    A->>F: New session context + updated report
```

FL must not be forced to wait for AMA. Define **prior report** as the consistent latest committed historical profile snapshot selected when feedback begins. In the demo stage, freeze a report revision before enqueueing AMA if feedback needs to demonstrably use history only; current session facts are passed separately. A later version may already contain current-session IDs, so explicitly deduplicate and avoid double counting. Store the revision/reference of the actual report used. If AMA or UMA commits during generation, the in-flight feedback remains tied to its snapshot; subsequent requests fetch fresh revision. Invalidate cached feedback or suppress a pending response when its evidence was deleted or access/consent revoked. Show "memory updated" or "update pending" rather than showing stale as fresh.

### Current session payload

"Full session" means all completed normalized attempted sentences/passages and relevant per-attempt scores, recognized text, timing, flags, label coverage, quality, source and refs for the current bounded practice session. Preserve chronological ordering. Do not send microphone audio, entire raw provider JSON or all previous raw sessions to FL. Retain exact records in DB. Choose max session size/duration and token caps up front; if session exceeds model context, split into complete bounded chunks with explicit coverage or a deterministic structured rollup and disclose summary mode; never silently discard information. Benchmark multilingual token counts.

### Reply path

The UI accepts a natural-language response to the feedback (not only thumbs up/down). Examples: "Explain in Hindi from now on", "Focus on fluency until Sunday", "I disagree that I struggle with that word", "Forget my earlier preference." Store the actual user message and reference to original feedback within retention scope; not a conversation with Azure. UMA uses the existing shared learner history to disambiguate, classify and reconcile. Confirm ambiguous destructive actions; user can correct/delete directly through authorized UI independently of model availability. Return just validated committed changes or explicit clarification/pending state.

## 4. The shared memory write model

- Provider evidence is immutable within allowed retention; an explicit correction attaches new evidence rather than editing the original provider response.
- UMA writes user-statement-domain preference, goal, correction or dispute proposals. It can read assessment hypotheses, but cannot convert statements into observed acoustic measurements.
- AMA writes evidence-domain observation/pattern proposals. It may use preferences for prioritization but cannot override an explicit user preference because of a score.
- FL has read access only and can generate suggestions; output is not authoritative memory. A feedback ID helps resolve what the user refers to.
- The deterministic memory service is sole writer: read snapshot revision, validate scope/schema/provenance/status/expected revision and consent, then atomically append mutation and commit new revision. On conflict reload and re-evaluate, or fail safely. User delete/correction wins over stale tasks.
- Construct compact historical report from live eligible data, including source and revision; invalidate caches on each relevant change. Never use a stale agent-generated report as authoritative truth if its evidence no longer exists.

## 5. Concurrency, failures and capacity

Foreground: independent immediate Azure metrics and fast hosted FL call at session completion or explicit feedback request. Agent work is background on completed session, important event or user reply, not each word. Provider calls count for all roles; background scheduling reserves capacity for FL. Session requests are bounded per user. Persist basic job state and ID so the API can report pending/success/rejected/deferred. MVP can use a single bounded worker and explicit retry/recovery on restart; don't claim crash-safe background execution unless tested. Upgrade to transactional claims/leases and queue when necessary. Do not hold DB locks during network/model calls.

| Problem | Handling |
|---|---|
| Azure canceled/no speech/malformed | Safe failure, no false evidence |
| Model timeout, 429 or free quota | Immediate scores remain; FL labeled template fallback or deferred; AMA/UMA jobs stay pending/retry only as allowed; no fake committed result |
| User edits while model works | Reject outdated revision/consent; reload and reevaluate; no resurrected facts |
| Wrong user/locale in model arguments | Backend scope enforcement rejects; model cannot select arbitrary owner |
| Partial/incomplete model response | Validate schema or bounded repair; do not write unsupported result |
| FL-generated false claim | Feedback output is not evidence; user can dispute; verify referenced IDs |
| Two agent writers touch same fact | Domain permissions plus transactional revision and reconciliation; no last-write-wins blindly |
| Restart | DB retains profile; resume pending jobs via explicit recovery path if implemented |
| Oversized session/input/quota | Bound inputs, notify, avoid silent truncation, prioritize legitimate user needs |

## 6. Frontend minimum

1. Auth/select locale/reference and record. Azure metrics immediately.
2. Session feedback area showing understandable answer based on current session + historical report with revision/time and evidence labels.
3. Natural-language reply field under feedback, allowing preference/goal/correction/clarification. Show status of UMA and accepted changes.
4. Memory panel with provider observations, inferred hypotheses, self-reported preferences/goals and provenance. User inspect/edit/delete controls.
5. Test old memory retrieval on another session, and show model/role selection or trace with actual configured IDs.
6. No need for a generic chat assistant, animated elaborate dashboards or separate custom UI for all 12 locales.

## 7. Proposed repository layout

```text
backend/
  api/                 HTTP routes and auth
  speech/              Azure adapter and normalization
  memory/              evidence, preferences, retrieval, report and validated writes
  agent/
    assessment_memory/ AMA
    user_memory/       UMA
    provider/          shared OpenRouter/Ollama adapters
  feedback/            read-only FL contextual generation
  jobs/                lightweight task/status; durable worker later
  db/                  migrations and constraints
frontend/              practice, feedback, reply, memory panel
tests/                 existing synthetic tests + new controlled memory tests
docs/                  this package
.env.example           placeholders only
```

Adapt to actual repository; reported speech paths remain described in evaluation. Neither these paths nor service deployment are confirmed code.

