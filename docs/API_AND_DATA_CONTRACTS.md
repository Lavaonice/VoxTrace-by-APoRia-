# Proposed API and data contracts — v0.4

[Index](README.md) · [Architecture](ARCHITECTURE.md) · [Memory](MEMORY_DESIGN.md)

> **v0.4 additions (27 December 2026):**
> - **Passage Generator endpoint:** `POST /api/v1/passages/generate` — stateless read-only adaptive passage generation taking `locale`, `difficulty`, `target_length` (words/sentences), and committed learner memory (`based_on_revision`). Returns generated passage text, targeted feature keys, `provider`, `model_id`, and `used_fallback`.
> - **Per-role provider + model configuration:** `GET/PATCH /api/v1/me/models` covers `ama_provider`/`ama_model`, `uma_provider`/`uma_model`, `fl_provider`/`fl_model`, and `pg_provider`/`pg_model`.
> - **Provider-independent LLM interface:** supports both direct OpenAI API (`OPENAI_API_KEY`) and OpenRouter (`OPENROUTER_API_KEY`) with structured JSON validation, timeouts, bounded retries, token/latency logging, and explicit deterministic fallback.

The following are proposed interfaces; inspect actual repository before implementing. Session feedback, assessment background memory, user-reply memory, and passage generation are explicitly separate operations.

## 1. API conventions

HTTPS, /api/v1; JSON except multipart audio. Validate auth token/session, derive owner server-side, enforce locale/profile scope, reject client-supplied owner as authority. IDs below are illustrative, production UUIDs. Timestamps UTC internally with locale-aware display/expiry. Use bounded upload/message size and request limits. Idempotency for side effects, optimistic expected revision for memory changes. Error codes 400/401/403/404/409/413/422/429/503 as appropriate; provider internals private. Acknowledged request is not necessarily a committed change.

## 2. MVP endpoint shortlist

| Method/path | Purpose |
|---|---|
| GET /healthz | Liveness (no secrets) |
| GET /api/v1/locales | Actual capability labels, experimental flags |
| POST /api/v1/sessions | Create authorized session, bind passage and locale |
| POST /api/v1/sessions/{id}/attempts | Upload bounded recording, passage version, Idempotency-Key; store normalized result and return scores |
| GET /api/v1/sessions/{id} | Session evidence and status |
| POST /api/v1/sessions/{id}/complete | Freeze current evidence IDs; enqueue one AMA task |
| POST /api/v1/sessions/{id}/feedback | Read freeze/latest report snapshot, generate FL; returns feedback or pending/fallback state |
| GET /api/v1/feedback/{id} | Retrieve specific authorized FL result and based_on_revision |
| POST /api/v1/feedback/{id}/reply | Persist user text tied to feedback ID, start UMA job, return 202 + job ID |
| GET /api/v1/jobs/{id} | Owner-scoped status, committed revision, changes/clarification or errors |
| GET /api/v1/me/memory/{locale} | Paginated authorized facts, hypotheses, provenance, report revision |
| PATCH /api/v1/me/memory/{locale}/items/{id} | Direct validated user correction, expected revision |
| DELETE /api/v1/me/memory/{locale}/items/{id} | Actual authorized memory deletion; invalidate derived report/caches, respect scope |
| GET /api/v1/me/progress/{locale} | Comparable anchor metrics (optional simple UI) |
| GET/PATCH /api/v1/me/models | Allowlisted model selection per role; admin/tester for MVP if necessary |
| POST /api/v1/me/consent | Purpose-specific consent and withdrawal |
| DELETE /api/v1/me/account | Authorized profile/account deletion (track complete or pending, do not promise unimplemented purge) |

P1: full portable memory export/import with validation, richer jobs/leases, object store/research integration. MVP proof of portability by actual model switch and shared state, not mandatory file export. Keep direct edit/delete routes independent of inference so user control works even if models fail.

## 3. Session and normalized assessment

Example session create request:
```json
{"locale":"ko-KR","level":"beginner","exercise_id":"demo-1"}
```
The response provides session ID and immutable passage ID/version/text; don't trust reference text that client provides. Upload audio and attempt key, resolve passage and ownership and call Azure. Validate SDK capabilities; persist normalized values with raw snapshot or minimized provider record per retention. Real zero is distinct from missing null. Fields of an illustrative assessment:
```json
{
  "schema_version":"assessment/1",
  "assessment_id":"demo-1",
  "session_id":"demo-s61",
  "locale":"ko-KR",
  "reference":{"passage_id":"demo-ko-1","version":1},
  "source":{"provider":"azure_speech","region":"centralindia","config":{"scale":"HundredMark","granularity":"Phoneme","miscue":true,"alphabet":"SAPI"}},
  "status":"succeeded",
  "capture_mode":"illustrative_synthetic",
  "metrics":{"accuracy":84,"fluency":99,"completeness":100,"pronunciation":90.2,"prosody":null},
  "quality":{"snr_db":44.7,"asr_confidence":0.98,"status":"unvalidated"},
  "coverage":{"named_phoneme":false,"syllables_key_present":true,"grapheme_labels":false},
  "words":[{"index":0,"surface":"안녕하세요","normalized":"안녕하세요","accuracy":null,"error_type":null,"offset_ms":null,"duration_ms":null,"phonemes":[{"index":0,"label":null,"label_source":"unlabeled_slot","accuracy":null}]}],
  "warnings":["Illustrative aggregate scores from reported TTS example; word details are placeholders, not raw measurements."]
}
```
Actual data must include exact normalized returned fields; sample not a raw Azure JSON. Validate passage version, quality and no-speech status before proposals. Completing session captures attempt IDs/order and version; changed session needs explicit new version, not duplicate inference under same idempotency key.

## 4. FL context and response

Context packet:
```json
{
  "schema_version":"feedback-context/1",
  "session_id":"demo-s61",
  "session_snapshot_version":1,
  "current_assessment_ids":["demo-1","demo-2"],
  "coverage_mode":"full_normalized_session",
  "historical_report":{"revision":8,"active_fact_refs":["demo-f1"],"pattern_refs":["demo-h1"]},
  "requested_feedback_language":"hi"
}
```
This abbreviated contract represents references; backend must materialize full normalized session attempts and compact report into actual model context. No raw audio, no unbounded raw history, no hidden truncation. For full coverage record attempt count, number included, and alternative chunk/summary mode if constrained.

Return feedback ID, model/provider ID, actual revision used, assessment refs, text, uncertainty/provenance and status. If AMA is still processing, show prior memory revision used and pending status. In-flight response whose source was deleted/withdrawn is invalid. User reply refers to actual FEEDBACK ID, not merely a random prompt.

## 5. UMA reply and update

```json
{"message":"Explain in Hindi from now on, and focus on fluency for the next seven days.","client_message_id":"demo-msg-key"}
```
Return HTTP 202:
```json
{"message_id":"demo-msg-1","job_id":"demo-uma-job","status":"queued"}
```

The UMA job reads specific feedback refs + authorized latest shared report to interpret the request. Provider-specific credentials aren't in message. It proposes typed changes, validated by memory service. Upon successful commit:
```json
{
  "job_id":"demo-uma-job",
  "status":"succeeded",
  "role":"UMA",
  "previous_revision":8,
  "committed_revision":9,
  "accepted_changes":[
    {"fact_id":"demo-f1","type":"preference","key":"explanation_language","value":"hi","source_message_id":"demo-msg-1","status":"active"},
    {"fact_id":"demo-f2","type":"goal","key":"practice_focus","value":"fluency","duration_days":7,"source_message_id":"demo-msg-1","status":"active"}
  ]
}
```
Actual temporary fact response includes resolved expiry timestamp and scope. Show user what really changed; clarification/no-op/failure distinct. User can cancel/modify/delete memory; re-read report on next feedback. Never infer deletion purely from ambiguous phrasing.

## 6. Common shared state, report and job contracts

- Profile key (owner_id, locale), revision; optional explicitly scoped global preferences later.
- Assessment evidence linked to session and passage version with provider-source metadata.
- Hypothesis keyed by profile and feature; candidate/invalidated in P0, confidence/evidence refs/dispute.
- User fact key/type/scope, value, source message or direct setting, active/superseded/expiry status.
- Feedback artifact with actual model, report revision, current session refs, output and status, not fact table.
- Reply event with feedback_id, owner scope, idempotency key; UMA job inputs point to it.
- AMA job inputs point to completed session snapshot; both jobs include role, model and expected memory revision.
- Report snapshot generated from active facts and evidence-backed patterns; stale cache removed or rebuilt on any relevant mutation. The FL cannot propose writes and receives only report data.

```mermaid
stateDiagram-v2
    [*] --> queued
    queued --> processing
    processing --> succeeded
    processing --> clarification
    processing --> noop
    processing --> deferred
    processing --> failed
    queued --> canceled
    processing --> canceled
    deferred --> queued: authorized bounded retry
```
Job status and final result belong to user. Use unique logical operation keys, transaction for final state + memory mutation, safe stale-write handling and recovery of pending jobs. MVP simple DB task record and bounded executor; transactional lease claim (SKIP LOCKED/lease expiry) later if real multi-worker tasks. If no auto recovery implemented, document it and allow safe manual retry using same key. Do not return success on failure or after consent withdrawal.

## 7. Data/SQL invariants and deletion

Composite scope/foreign keys for child rows; unique logical session/attempt/job/reply IDs, one active preference per key/scope, unique monotonic version per profile, and matching role permission. Enforce database RLS where supported, and restrict privileged service functions (worker/service roles may bypass RLS, so explicitly scope every query); test both HTTP and tool authorization. DB writes made only by service code. Short transaction checks expected revision, permission, live sources and consent; refresh or safely reject conflicts.

Deleting a selected fact removes the active content (and any copies under service control, subject to documented retention), invalidates report and generated memory that relied on it, fences stale pending tasks, prevents resurrection via replay of stored learner message, expires caches and handles backup retention. Do not conflate invalidate with purge. For deleting provider assessment, remove dependent evidence and recompute affected patterns. For actual account deletion, follow privacy document. Public export/import not required P0; optional later schema includes version, active facts, evidence references/summaries, hypotheses, intervention history, manifest/checksum, excludes credentials/audio/private unrelated data and respects ownership.

## 8. Frontend integration states

Practice: recording, uploading, immediate assessment, missing field warning, failed/cancelled. Session completion: FL pending, personalized feedback or explicit fallback, report revision and AMA pending/complete. Learner response: "submitted", "processing", "memory updated", "clarification needed", "nothing retained" or "failed/retry"; actual accepted changes. Memory panel: distinct provider, inferred and self-report cards; edit/delete and reload; next session FL uses latest report. Do not present generated suggestions as verified observations or claim sound-level labeling beyond provider evidence.

