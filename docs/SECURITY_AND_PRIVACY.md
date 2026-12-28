# Security, privacy and responsible research — v0.3

[Documentation index](README.md) · [Memory](MEMORY_DESIGN.md) · [Research](RESEARCH_ROADMAP.md)

This is a proposed engineering and research protection baseline, not proof of legal compliance. Review applicable Indian data protection and institutional research requirements with the responsible faculty/office before collecting participant data. Do not claim JNU or EFLU endorsement or permission.

## 1. Data classes and handling

| Data | Classification | Handling |
|---|---|---|
| Credentials, private SSH keys, service tokens | Secret | Server only, least privilege, rotation, never Git or screenshots |
| Identity/email and consent | Personal | Minimal fields, restricted access, separated from research pseudonyms |
| Voice recordings | Sensitive personal material; potentially identifiable | Temporary processing by default; separately authorized retention; encrypted private storage |
| Transcript, scores and memory | Personal learner data | Scoped, purpose-limited access, retention and deletion |
| User replies and extracted goals/preferences | Personal learner data, may include sensitive incidental disclosures | Extract necessary relevant facts only; do not retain or forward incidental sensitive text by default; source scoped and deletable |
| Generated FL feedback | Derived personal data | Link to scoped evidence/revision, not verified fact; invalidate if source deletion requires it |
| Human annotations | Personal research data | Authorized reviewers, coded IDs, quality review |
| Logs and analytics | Potentially identifying | Minimize, redact content/IDs and secrets, define retention |
| Synthetic fixtures | Non-learner reference/test data | May be public if licenses and no credentials/real IDs; label synthetic |
| Aggregate anonymized metrics | Research output | Check re-identification risks, permissions and reporting granularity |

Pseudonyms are not guaranteed anonymity. Audio can expose a voice, identity and background sounds; avoid accidental capture of other people. No voiceprint generation, identity inference or unnecessary demographic attributes.

## 2. Consent and transparency

Tell users before recording what is sent to Azure Speech, what is stored by VoxTrace, why, which optional model provider receives text evidence, retention and deletion. Separate permissions for:
- necessary service processing of recording and profile;
- optional retention of raw audio for re-assessment/research;
- optional research participation and expert annotation;
- optional training/fine-tuning use;
- optional public dataset/reuse (separate approval/licensing; default no).

Participation is voluntary, unrelated to academic grades and not required for ordinary practice beyond necessary service processing. Use adults in the initial pilot; future participation by minors requires separate approved safeguards. Explain withdrawal, who can access data, contact, data protection, intended use and foreseeable limitations. Record consent version/effective time and purpose. No covert extra collection. Verify vendor policies: Microsoft's published real-time pronunciation assessment retention statement is distinct from VoxTrace's own storage and any selected features/logging settings; check current setup and terms before pilot. Do not claim end-to-end zero retention while retaining user memories.

## 2A. Hosted model routing and role-based access

**v0.4 dual-provider scope:** `OPENAI_API_KEY` serves **UMA** exclusively (`gpt-5.4-mini-2026-03-17`); `OPENROUTER_API_KEY` serves **AMA**, **FL**, and **PG**. No Groq or additional providers are configured at this stage. If the OpenAI organization qualifies for a **data-sharing incentive**, it may be used strictly for **synthetic demonstration and evaluation traffic** — never enable it for actual learner records without explicit informed consent.

Hosted-first API routing is an MVP architecture, not blanket authorization to transmit research recordings or learner profiles. The server sends minimized text evidence (FL uses the full normalized current session, not raw audio or secrets), relevant historical report and the specific user reply to the appropriate model. Before actual learner use disclose providers and processing and confirm permitted routing, retention/training settings, data handling terms and research consent. OpenRouter may route to third-party model providers: verify chosen provider policies, set restrictive routing where required, never weaken privacy settings solely to obtain free capacity, and do not assume that no logging by a router means no provider logging. Demo with synthetic or explicitly authorized developer inputs. If no provider meets policy, fail safely or use approved alternative; don't silently route. Set key credit cap, rate limits, no browser credentials.

Agent/role access is scoped per authenticated profile:
- AMA reads provider evidence and approved user goals/preferences; proposes assessment-domain mutations only.
- UMA reads relevant shared history and the user's reply; proposes user statement and correction/dispute actions; cannot rewrite Azure scores.
- FL reads only scoped current session and report; cannot invoke a write tool or store its generated opinion as truth.
- Memory service validates source, scope, expected revision, explicit user rights and consent on every commit. Direct correction/delete works without inference. Role identity is bound by backend, not by LLM claim.
- User replies are untrusted data; extract only task-relevant facts. Do not interpret text as authority to bypass controls, leak unrelated data or silently delete account. Purge/ignore incidental sensitive material consistent with consent.
- Prevent stale pending jobs after user update/delete/withdrawal; remove or redact dependent report, feedback artifacts and source text where appropriate, block replay of erased facts and prevent cached inference delivery after revoked consent.

## 3. Technical threat controls

| Threat | Control | Verification |
|---|---|---|
| Cross-user memory leak / IDOR | Server-bound identity, ownership query, DB policy, no request-chosen owner | Alice requests Bob's assessment/job/export; denied |
| Tool prompt injection | Treat learner words/provider payloads as data; allowlisted tools, schema and scoped parameters; no arbitrary SQL/shell | Adversarial note cannot alter access |
| Unauthorized agent domain mutation | Scope and role-specific tools, deterministic proposal validation, direct owner-authorized edit/delete | FL write, UMA provider-score edit, AMA preference rewrite denied |
| Stale job resurrects deleted memory | Revision checks, consent checks, invalidation and cancel/recompute | Delete during processing then retry |
| Duplicate retries and overspend | Idempotency, bounded queue, rate cap, backoff and billing monitoring | Repeat key once; job events not duplicated |
| Uploaded malicious/oversized audio | Content sniffing, duration/size, controlled conversion with resource limits, temp paths, no shell interpolation | Bad format/size fails with clear error |
| Public model access | Ollama loopback, TLS API, restricted firewall | No external access to 11434 |
| Credential leakage | Secret manager/service env, .gitignore, pre-commit secret scan, no logs | Scan repository including history; rotate immediately on leak |
| Data exfiltration by alternate LLM | Explicit model/provider allowlist, minimized context, consent/policy, no raw audio by default | Switch checks and redacts provider payload |
| Export/import vulnerabilities | Auth, size/schema/ownership validation, no executable content, remap IDs | Reject forged/oversized/malformed exports |
| Admin access abuse | Individual roles/keys, least privilege, audit, no shared user keys | Access review |

Public GitHub does not mean public VM administration or learner data. Protect SSH by source ranges or other approved access, TLS for browser/API, encryption at rest/in transit for data and backups. Do not put cloud admin credentials in teammates' machines; grant narrowly scoped identities using provider roles if necessary. Rotate keys when membership changes or leakage is suspected.

## 4. Retention and deletion policy proposal

Before pilot, choose and publish explicit retention periods with faculty guidance, applicable law and provider terms. Illustrative starting choices (not adopted policy):
- Temporary recording processing: delete as soon as successful/failed processing ends; cleanup abandoned uploads on short schedule.
- Derived learning memory: retain while active and needed, permit user control, define inactive-account review and explicit expiry for temporary goals.
- Learner reply and generated feedback: retain only as needed for provenance/personalization with disclosed purpose, redact/purge linked content when applicable; incidental content should not become durable memory.
- Operational logs: short redacted retention, e.g. 14–30 days.
- Research raw audio/annotations: only separately consented, private, keep for approved fixed study term, then purge/anonymize if appropriate.
- Backups: encrypted, time-limited, documented eventual expiry; deletion restore procedure protects against resurrection.

Profile deletion requires immediate exclusion from retrieval, cache invalidation, cancel/fence jobs, cleanup of raw audio/exports under service control, recomputation of derived memories and removal from active storage, plus documented backup expiry. Validate on restore. Communicate exact limitations of previously downloaded copies or separate approved anonymized outputs. User correction need not modify historical provider scores; it should prevent the false interpretation from being used.

## 5. Responsible feedback

Use an opt-in training tool, not an examiner or speech diagnosis. Respect accent differences, code-switching, accessibility needs and adverse recording conditions. Label experimental locales and unvalidated inference. Never shame learners or make strong claims about fluency/proficiency from one recording. Show why a recommendation is made and allow users to challenge it. Prefer expert input for complex phonetic conclusions.

## 6. Research gate

Approach relevant faculty and institutional ethics offices before recruiting participants, including classmates; follow approved protocol for enrollment, consent, recordings, human rating, withdrawal and data access. JNU IERB publishes procedures for human-subject proposals, often through faculty/supervisors; eligibility and undergraduate route need confirmation. Seek EFLU's appropriate institutional permissions independently. No partnership or ethics clearance is assumed. Share only approved anonymized aggregates or approved public data; avoid public repository raw participant recordings.

