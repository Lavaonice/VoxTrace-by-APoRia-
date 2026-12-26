# Hackathon MVP, team handoff and demo — v0.3

[Index](README.md) · [Architecture](ARCHITECTURE.md) · [Evaluation](EVALUATION.md)

**Deadline:** official website states 27 December 2026, 11:59 PM IST. Website calls for a 2–3 minute demo; third-party review reported a PDF saying two minutes, not independently inspected here. Aim around 2 minutes, verify submission portal/PDF and official instructions. The MVP must demonstrate the actual PS08 memory features; do not spend remaining hours on the optional Azure VM or future research.

## 1. Build one coherent vertical slice

Core story: **assessment evidence → historical feedback → learner reply → two scoped memory agents update shared profile → later feedback uses revised memory → verified correction/deletion and portability**.

1. Inspect working repo, keep synthetic data and Azure adapter, no credentials in Git. Freeze normalized parser shared across languages; demo English/Korean (one if time). Actual supported locales can stay available without building custom UI for each.
2. Create database schema/migrations for profile, attempts, assessment observations, facts, hypotheses, feedback, replies and task state. Auth ownership and idempotency from start.
3. Save assessment and return immediate provider metrics; freeze complete session evidence.
4. FL hosted adapter reads full normalized current session + compact historical report and produces understandable personalized feedback; show exact used revision. Provide a no-memory run on identical current session for later comparison.
5. AMA bounded model actions retrieve old evidence and propose candidate pattern or defer, validated writes update same database.
6. Add natural-language reply input tied to feedback ID. UMA reads existing profile, extracts durable/temporary fact, resolves conflict, proposes validated update, returns actual change or clarification.
7. In subsequent feedback show both agents' contributions. Actually switch model ID for at least one role, preserve same memory state; test two different agent scopes and traces.
8. User inspects/corrects/deletes memory; test next retrieval/feedback after delete and stale job. Build minimal status, no need full chatbot or complex queue.
9. Run persistence restart, two-user isolation, no-memory vs history, scope/provenance, quota and fallback checks; document outcomes.
10. Record demo and submit with verified public repo links and truthful AI disclosure.

**Do not require** full export/import, durable multi-worker leases, 8-state hypotheses, cloud VM, model fine-tuning, all 12 specialized UIs, or actual JNU/EFLU research approval for submission. Keep them documented as later. P0 simple candidate/invalidated, fact active/superseded/expiry, minimal persisted task status and bounded retries. Values proposed, not verified code.

## 2. Parallel workstreams (actual teammates assign responsibilities)

| Workstream | Deliverable | Definition of done |
|---|---|---|
| Architecture/integration | Freeze role contract, evidence policy and shared model adapters | Working slice with truthful status and role/model separation |
| Speech/backend | Azure wrapper, normalized results, session snapshot, immediate scores | Missing fields handled, no false scores, reference fixed |
| Shared memory / persistence | Scoped DB tables, revision, report, retrieval and direct edits/deletion | Reopen/restart, old evidence retrieved, no cross-user leakage or stale resurrection |
| AMA | Bounded assessment read/action/proposal loop | Candidate vs defer based on evidence, can read active user goals, approved update |
| UMA | Reply parse, stored facts, conflict resolution and correction requests | Durable/temporary/conflict/no-op examples, can read AMA observation, real validated updates |
| FL/frontend | Fast hosted feedback, current + report, reply and memory UI | Correct source values, revision displayed, preference change changes response, no FL writes |
| QA/deployment | Hosted adapter checks, smoke and memory tests, repo hygiene and demo | Actual run/time/roles, no claims of untested scale |

One member may own multiple roles. Assign actual people and record PRs/testing/design contributions, not generic claims of equal contribution. Each change must be reviewed; use feature branches + PRs and verified protections if plan permits. No shared cloud keys. Do not copy old unrelated projects if hackathon rules prohibit reuse.

## 3. Suggested deadline timeboxes (relative)

| Timebox | Integration checkpoint |
|---|---|
| First 1–2 h | Freeze scope/contracts, inspect Azure, DB and hosted model quota, test actual models; split team ownership |
| Next 2–4 h | Auth/assess/persist + FL on frozen session + prior report, front-end read/feedback |
| Next 2–4 h | AMA and UMA structured actions, natural reply flow, revision commits, simple status |
| Next 2–3 h | Direct memory control, actual model switch, both directions of sharing, restart and isolation |
| Reserve 2 h | Run tests and fix only critical bugs; freeze, record video, verify links/deadline |

These are rough targets, not effort guarantees. In remaining time, prioritize working persistence, both agent roles and reply flow, user control and model switch over polished UI. If a feature is incomplete, demonstrate honest subset. A local working demo may be sufficient if rules don't require a live URL; confirm submission instructions.

## 4. Proposed compact demo (~2 minutes)

| Time | Show |
|---|---|
| 0:00–0:12 | PS08: two memory agents, one read-only feedback LLM, shared DB |
| 0:12–0:30 | Actual assessment or labeled synthetic fixture, full normalized session + historical report → personalized FL |
| 0:30–0:48 | AMA role trace, old evidence retrieved, candidate pattern and version committed |
| 0:48–1:08 | User replies to feedback: "Hindi from now on; fluency for seven days"; UMA reads AMA memory, extracts and commits facts |
| 1:08–1:27 | New session/actual alternate model reads same shared report; show FL respects new facts, AMA sees user goal |
| 1:27–1:45 | Change or delete preference/hypothesis with verification, old value absent; show no-memory comparator or test result |
| 1:45–1:58 | 12 synthetic-language test summary and explicit limitations; link docs and public repo |

Exact duration ~118 seconds; trim if stricter rules. Use actual recorded run or time-lapse for slow inference and label it. Do not fabricate tool traces/history or claim synthetic test is real student cohort. Show genuine role separation; model A and B can use same memory without supplying one long chat. No secrets or sensitive user data on video.

## 5. Acceptance checklist (mark only after verification)

- [ ] Auth/session/attempt persistence and Azure live or transparently labeled fixture.
- [ ] Full normalized session + compact prior report actually delivered to FL.
- [ ] FL output grounded, actual model/version and report revision shown; no write capability.
- [ ] AMA retrieves relevant older evidence and updates candidate or defers.
- [ ] User can reply naturally to feedback; UMA extracts meaningful facts, expiry, changed preferences and safe clarifications.
- [ ] Agent 1 reads Agent 2's fact and Agent 2 reads Agent 1's relevant evidence (scope/trace); shared report updates for FL.
- [ ] Two actual model configurations access unchanged memory snapshot.
- [ ] Direct correction/invalidation and actual deletion with next feedback/retrieval verification; no stale resurrection.
- [ ] Restart recovery of persisted memory; task status/failure honest.
- [ ] No-memory comparison and small labeled retrieval/decision/update evaluation; exact denominators.
- [ ] Two-user negative authorization and model role/writes tested.
- [ ] OpenRouter actual quota verified, safe errors and caps; no cloud key leaked.
- [ ] Benchmark claims remain synthetic; experimental languages labeled.
- [ ] Root README matches implemented state; all AI tools actually used disclosed; no old-project code prohibited by organizer.
- [ ] Public GitHub, verified team membership and video/deadline submission.

## 6. Contributions and AI disclosure

Document actual contribution categories: idea/concept, system design, implementation, data/test generation, testing/debugging, review, deployment, docs. Collaborator invitation alone is not contribution; commit counts alone not proof either. Suggested record:

| Member (fill confirmed) | Concept/design | Coding | Validation/review | Evidence |
|---|---|---|---|---|
| Team member | Confirm | Confirm | Confirm | PR/issues/notes |
| Team member | Confirm | Confirm | Confirm | PR/issues/notes |

ChatGPT helped refine the architecture, parse benchmark reports, generate and revise docs. Claude reviewed the earlier docs as reported and identified the conversation/shared-agent/scope gaps. Disclose actual development coding assistants and actual nature/extent of use (not invented names/work). Runtime Azure Speech and LLM providers are parts of the system, not necessarily coding assistance. Team validates code, claims, security and licenses. Review official rules.

## 7. After the hackathon

Tag genuine submitted commit and preserve evaluation evidence/model IDs. Move from single server hosted MVP to measured scaling, optionally local AMA, durable workers, exports, human validation, privacy-approved research at relevant institutions. Preserve architecture without making future ambition a requirement for submission.

