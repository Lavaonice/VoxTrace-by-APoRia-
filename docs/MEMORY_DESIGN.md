# Persistent, portable shared learner memory — v0.3

[Documentation index](README.md) · [Agent](AGENT_DESIGN.md) · [API and data](API_AND_DATA_CONTRACTS.md)

## 1. Core distinction

A context window is the number of tokens a model can process in an inference; it is not the learner's long-term memory. The optional local AMA experiment starts with a 4K context budget; hosted feedback LLM can use a larger tested context for the full bounded normalized current session plus compact past report. Both reuse a persistent database containing years of authorized observations. The model never needs to load all raw JSONs or all conversation history simultaneously. The memory exists outside model weights and is transferable across models. A model cannot reliably "learn" from every request by automatically updating its weights; do not describe normal persistence as training.

## 1A. The shared-memory contract for all three roles

The Assessment Memory Agent (AMA) manages derived evidence-based observations, candidate patterns and historical report inputs. The User Memory Agent (UMA) manages meaningful facts extracted from learner replies to FL, preferences, goals, conflicts, correction requests and explicit constraints. Both read the same authorized profile, including the other agent's contributions; the separate Feedback LLM (FL) consumes the complete normalized current session plus a compact historical report but has no write tools. The deterministic memory service commits all changes, not the models. This is the central PS08 demonstration.

### Separate memory namespaces and scope

| Domain | Examples | Source and allowed proposed writer |
|---|---|---|
| Provider evidence | Accuracy 78, omission flag, unnamed phoneme slots | Azure adapter only, raw observations immutable during valid retention |
| Assessment-derived | Recurring low score for matched word feature, candidate hypothesis | AMA proposal referencing valid evidence IDs |
| User-stated facts | Preference for explanation in Hindi, native-language self-report, learning goal | UMA proposal anchored to a user message or explicit setting |
| Time-limited goals | Practice fluency until explicitly defined expiry | UMA, expiry computed by service |
| Corrections/disputes | "This proposed weakness is wrong" | User via UI or UMA proposal with source; no silent rewriting of provider evidence |
| Intervention outcome | Assigned exercise, comparable follow-up | Assessment evidence and confirmed activity, not FL suggestion alone |
| Feedback artifact | Generated explanation, source refs and report revision | FL response log/artifact only; never a verified memory fact |

Scope: default to learner/locale for target-language facts; a user-authorized global preference can apply to multiple profiles (e.g. explanation language). Implement profile-scoped MVP first; if global preferences supported, store explicit scope and deterministic precedence (locale-specific explicit override, then global default). No cross-user sharing and no unconsented cross-language profile merging.

### Classifying natural-language replies

Explicit preference/goal: store canonical key and value with provenance. Explicit change: resolve matching active fact, supersede and keep permitted revision history. Temporary instruction: expires at a server-resolved date/time; no active retrieval after expiry. Tentative/ambiguous statement: clarify or mark non-authoritative candidate, not durable fact. Dispute: reference a hypothesis or feedback ID and mark contested/disputed without altering provider observations. Explicit forget/delete: authenticate, resolve exact target, confirm if ambiguous/destructive and apply deletion service; no unrestricted agent deletion. Incidental praise or chatter: no persistent write. User correction takes priority over stale inferences.

### Shared snapshot and revision example

1. AMA reads revision 4 and proposes an assessment pattern with evidence IDs; validated write creates revision 5.
2. UMA reads revision 5 when learner responds "focus on fluency for seven days and explain in Hindi"; sees existing pattern and preference. Validated fact changes create revision 6 and an expiry.
3. FL uses revision 6 with full normalized next/current session and produces feedback; records revision used without mutating state.
4. Learner changes language to English; UMA reads latest report and proposes superseding fact; revision 7 replaces the active value.
5. If an old AMA job based on revision 5 attempts to commit after revision 7, reject/reload and re-evaluate; it cannot resurrect the superseded preference.
6. A compact report rebuild uses active facts and valid evidence only. If user deletes supporting evidence or revokes access, remove affected report/caches and fence pending inference. FL never reads revoked/deleted facts from previous generated text.

This example uses synthetic values; it is not a measured demo.

## 2. Memory layers

| Layer | Stored content | Lifetime / update | Example |
|---|---|---|---|
| Working/session | Current passage, recent attempt references, pending agent action | Session-scoped, limited; close on completion | Last score and exercise |
| Episodic/evidence | Immutable observations, scores, original provider response or minimized snapshot, context and metric coverage | Durable within retention and consent; new events append; deletion honored | Word score 62 with no named phonemes |
| Semantic/consolidated | User goals, recurring patterns, statistics, confidence, status and evidence links | Versioned, revised when evidence changes | Repeated low scores on selected words with final consonants; hypothesis, not diagnosis |
| Intervention/procedural | Assigned exercises, target hypotheses, anchor comparator, follow-up outcomes | Durable version history; update on outcome | Exercise type and matched follow-up change |
| Decision/audit | Agent/model/schema version, concise reason, permitted tool calls, accepted/rejected proposal, affected evidence IDs | Limited retention, scrub on deletion | Agent selected minimal-pair diagnostic based on three attempts |

Some user preferences (e.g. difficulty preference) may be recorded directly as user statements, separately from inferences. Aggregate stats are derived caches and can be recomputed from live evidence.

## 3. Proposed storage entities and invariants

| Entity | Essential fields |
|---|---|
| Learner | owner UUID, created_at, timezone, consent state, account status |
| Language profile | owner UUID, locale, self-reported level and optional L1, current memory revision, preferences |
| Passage | passage_id, locale, version, text, prompt_kind, difficulty, linguistic tags, anchor group, source/license |
| Session | session_id, owner, locale, start/end, selected model_id, status |
| Assessment | assessment_id, owner, session, locale, passage_id/version, attempt key, metrics, provider configuration, quality status, timestamp |
| Evidence unit | evidence_id, assessment_id, owner/locale, source type, unit kind, surface text/index, timing, value, label availability, flags |
| User fact | fact_id, owner, scope/locale, type, canonical_key, value, source_message_id, valid_from, expires_at, status, revision, supersedes |
| Feedback | feedback_id, owner, session_id, locale, model_id/provider, assessment refs, based_on_revision, text, status, retained source links |
| Learner reply | message_id, owner, feedback_id, locale, received_at, text, idempotency_key, status, consent scope |
| Shared report | profile_id, revision, compact active facts and evidence-linked summaries, created_at, included refs (cache, not sole truth) |
| Hypothesis | hypothesis_id, owner, locale, feature_type, feature_key, status, confidence indicator, support/refute evidence references, revision, reason |
| Memory event | event_id, owner, locale, revision, action, actor type, evidence refs, timestamps, previous/new state reference |
| Intervention | exercise_id, owner, locale, target refs, chosen prompt, model/version, status, comparator group, outcome references |
| Agent job | job_id, owner, locale, role (AMA/UMA), session or reply ID, input refs, expected revision, model id, status, attempts, idempotency token; future lease |
| Consent event | subject, action/version, permitted purpose, effective timestamp, withdrawal |
| Export schema | schema_version, generated_at, profile, allowed evidence, hypotheses, interventions, provenance manifest |

Owner + locale form the authorization scope for learner data. Child rows' scope must match parent scope; enforce with foreign keys or scoped composite keys. Enforce a unique logical assessment idempotency key per owner/session, monotonic revision per profile, and unique job completion key. Keep raw audio outside relational rows. Nullable metrics preserve absence. Null labels remain unknown. Never use the target language as global identity. A learner can have independent Korean and English profiles; cross-language transfer, if later supported, must be explicitly authorized and evidence-qualified.

Recommended indexes: (owner, locale, captured_at DESC), (owner, locale, feature_key), (owner, locale, status), (session_id, owner), (job status, available_at), unique attempt and event keys. Don't start with vector storage by default: structured lookup fits the MVP. Optional embeddings may later help with semantic search over explanations but never replace authorization, exact identifiers or numerical evidence.

## 4. What gets written?

### Step A — ingestion and data quality

Normalize and store the genuine assessment only when the result is successful; preserve canceled/no-speech statuses separately. Use a quality indicator based on supported data, audio properties, and locale-specific calibrated thresholds; unknown quality is not a reason to invent confidence. A candidate with omitted fields should not become a low numerical score by default. Provider confidence, SNR and human judgments are different concepts.

### Step B — derive observations

Examples: "this word appeared with a low accuracy score", "omission was flagged", "this anchor exercise had slower fluency", "subword score 43 at a time interval but identity unavailable." Each observation is evidence, not necessarily the cause.

For stable grouping compare the same normalized feature key, locale, passage or comparable anchor set, provider configuration, attempt conditions and time window. Preserve original punctuation and provider segmentation. Maintain surface and normalized representations rather than destructive normalization. Store support/refute links and distinct session counts to avoid treating repeated submissions or identical audio as independent evidence.

### Step C — consolidate hypotheses

AMA proposes assessment hypotheses; UMA proposes user fact/correction changes; deterministic code computes statistics and validates the evidence. For the narrowed hackathon use candidate/invalidated plus a dispute indicator and evidence links, with explicit preference supersession/expiry. The richer state machine below is a **post-hackathon** extension:

```mermaid
stateDiagram-v2
    [*] --> candidate
    candidate --> supported: repeated comparable evidence
    candidate --> rejected: insufficient or contrary evidence
    supported --> improving: better comparable outcome
    supported --> contested: contradiction or user correction
    improving --> resolved: repeated improvement
    contested --> supported: new verified support
    contested --> rejected: refuted
    resolved --> candidate: recurrence
    candidate --> invalidated: user deletion or invalid evidence
    supported --> invalidated: user deletion or invalid evidence
    contested --> invalidated: user deletion or invalid evidence
    improving --> invalidated: user deletion or invalid evidence
    resolved --> invalidated: user deletion or invalid evidence
```

Status is not a clinical or academic determination. In the later richer lifecycle, "Supported" means observed evidence supports a bounded pattern, not that a phonetic substitution is definitively established. For later calibration, consider a transparent heuristic: require at least 3 distinct comparable attempts across at least 2 sessions before promoting a candidate recurrent pattern, exclude low-quality/uncertain records from hard decisions, and require multiple comparable improved outcomes before resolution. These thresholds are design defaults to calibrate, not validated cutoffs.

Potential confidence dimensions: evidence count, diversity of sessions/words, comparability, agreement between independent raters, label provenance and contrary observations. Store dimensions rather than arbitrary precision. If a numeric probability is later used it must be calibrated; for MVP use low/medium/high with reasons and clear distinctions between observed word pattern and inferred sound hypothesis.

## 5. Retrieval across long history

Retrieval is scoped and task dependent:

1. Authenticate; resolve owner and locale from server state.
2. Select the working session (current valid attempts).
3. Include stable preferences, active hypotheses, intervention outcomes and compact summary for this profile.
4. Retrieve exact matches by normalized word/feature, anchor group, evidence type, and passage/version.
5. Include recent evidence, historically important repeated observations, and *contradictory* evidence. Do not use recency alone.
6. Deduplicate identical attempts and compress statistics. Keep a small number of supporting and refuting evidence IDs with timestamps.
7. Rank eligible evidence using configurable signals such as feature match, comparability, evidence quality, recency, distinct-session support. A deterministic scoring function is easier to audit than an LLM-only retrieval.
8. Apply a hard token/item cap, with pagination or tool-driven follow-up if necessary. Summarize selected evidence using trusted statistics; when old rows expire, show that supporting evidence is unavailable.
9. Record retrieved IDs and schema revision in a concise decision trace for validation.

Illustrative ranking heuristic (not a trained model): sort first by exact feature/anchor match and label reliability; then by recency, quality and distinct session; reserve some of the budget for older contradictory evidence. Validate precision/recall against hand-labeled relevance examples. Avoid blindly stuffing raw provider JSON into prompts.

### Example: session 61

On a learner's 61st Korean session, current word-level evidence is low for one item. AMA sees two active hypotheses, their reliability and historical references. It calls a retrieval tool for a specific word-feature and obtains records from sessions 3, 11, 24 and 57 plus a recent counterexample. It proposes further contrastive evidence or a diagnostic recommendation rather than declaring a fixed pronunciation defect. FL can communicate that recommendation. The database records a decision and the new evidence, even though the model never read all 60 sessions at once.

## 6. Correctness under concurrent updates

Both agent types capture a profile revision at read time; in MVP use simple persisted job/status and atomic compare-and-set. On every commit the memory service verifies the revision, role permission and consent state still match. Future multi-worker delivery can use durable leases and bounded recovery. If they differ, the job recomputes from the newest valid state (bounded retry), or marks conflict/deferred. A short profile-level row lock or optimistic compare-and-set serializes commits for the same owner/locale; other users remain independent. Do not hold database locks across expensive speech or model calls. The final write of the proposed changes + event + profile revision + task result (and any actual confirmed exercise assignment) is one transaction.

Retries must never duplicate an assessment, memory revision or exercise. Use unique keys for logical operations. Deletions and user-corrected records are not resurrected by stale jobs or retries. Database-level authorization is required in addition to API checks; worker credentials are privileged only to execute the scoped service methods.

## 7. User inspection, correction and deletion

- Show what the agent remembers (label, origin, evidence dates, confidence, status).
- Allow user to dispute/correct a hypothesis, optionally give a corrected statement. Record the user statement as such; do not alter original provider measurements.
- An invalidated hypothesis is excluded from active inference and recommendation. Updates based on old versions are rejected. The explicit user may see permissible status history. Actual deletion removes content under defined retention policy, not merely invalidates. For facts derived from user replies, fence replay of those messages and remove or redact corresponding deleted content from retained reports/feedback and source message as requested.
- Deleting underlying assessment evidence removes or recomputes derived patterns, invalidates caches/embeddings, cancels affected pending work, and removes affected exports within the service's control where feasible.
- Whole-profile/account deletion follows a defined process including private object storage and bounded backup expiration; distinguish soft invalidate ("don't use") from actual purge ("remove data").
- Audit data may retain minimal non-identifying action counters where permitted; no retained text or IDs that recreate deleted personal evidence. See privacy document for scope and retention decisions.
- A portable package downloaded by a user is outside server deletion control; communicate that clearly.

## 8. Model portability and memory transfer

Portability has two levels (provider/role sharing is P0; full export/import is P1):
1. **Provider switch:** AMA and UMA call the same scoped memory service with different domain permissions; FL consumes its read-only report. Separate model IDs may run against the same revision. Store adapter/model version per decision. The selected model can change without changing learner identity.
2. **Export/import:** versioned JSON (documented contract) with preferences, evidence summaries/refs, hypotheses, exercise history and provenance. Omit keys, auth tokens, private third-party data and raw audio by default. Include a checksum manifest for integrity (not identity or authorization).

Export under authenticated ownership. Import validates schema, local size limits, allowed fields and reference integrity, handles duplicate IDs with deterministic remapping/dedupe and reviews conflicts before merge. Owner identity comes from authenticated destination, not an untrusted package. Sensitive data export/import requires user approval; do not silently transfer data to another third-party LLM provider. Version migrations and rejected field handling must be explicit. After switch, test retained evidence IDs and behavior, not identical wording or identical scores.

## 9. Memory quality tests

- Fresh profile, append one assessment, restart process, retrieve same observation.
- Seed distinct users with similarly named words; no cross-user reads, writes, export or job results.
- Seed long history with one relevant old item; verify retrieval includes that old item.
- Include refuting evidence, ensure confidence or status can change.
- Correct/delete observation, retry stale job, prove deleted data not returned.
- Import malformed/corrupt/foreign-owned export; reject or explicitly remap authorized data.
- Switch real model adapters and show the same memory snapshot/read scope.
- Measure retrieval recall, precision, old-evidence recovery, token counts, and relevance of selected intervention.


## 10. MVP memory policies and cross-agent tests

- Use simple durable fact statuses (active, superseded, expired; invalidated for disputed hypotheses; actual delete removes content and prevents recreation). Keep only permissible audit metadata; deleted content must not remain in summaries or old prompt caches.
- At most one active non-expired value for a single-valued preference key and scope. Some goals can coexist; make the cardinality explicit. Temporary goals may temporarily override a durable default without destroying it.
- Attribution matters: direct user statements outrank inferred preferences; independent evidence is not superseded by a user preference change. Agent1 cannot overwrite explanation language; Agent2 cannot set a provider score. Record disputes as such.
- Test memory sharing both directions: seed AMA evidence, UMA reads it to resolve a complaint; UMA writes Hindi/fluency preference, AMA retrieves it in next job and FL uses the same revision. Show real tool responses with scope IDs, not simply identical model prompt history.
- Compare a no-history FL run with latest-report FL on the same normalized session and model; user feedback should materially change only relevant personalization, not scores. Evaluate update correctness, retrieval relevance and factual consistency separately from language learning improvement.
- Ensure expiry (e.g. seven-day goal) with controllable test clock, no-op chatter, conflicting preference, ambiguity, actual deletion, model switch, restart, two-user isolation and race between agents. Test that FL cannot write. See EVALUATION.md.

