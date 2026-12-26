# Decision log — v0.3, 26 December 2026

[Index](README.md)

This revision documents the user's clarified design following a third-party review by Claude and the subsequent discussion. It supersedes any conflicting earlier roadmap. Nothing here establishes implementation or test completion.

| Earlier plan | v0.3 decision | Why |
|---|---|---|
| One memory/feedback/planning agent (or generic two-role tutor/curator) | Two memory-producing agents + separate read-only feedback LLM | Distinct evidence collection, conversation extraction and learner-facing communication |
| Agent actively generates immediate feedback | FL receives full normalized current session evidence + compact latest historical report | Feedback speed matters; background memory consolidation can lag |
| Agent 2 mainly planned exercises | UMA extracts meaningful learner replies and updates shared memory with existing context | Natural conversation extraction and true inter-agent memory sharing satisfy PS08 |
| Qwen on Azure VM before deadline | OpenRouter first; 8 GiB Azure/Qwen candidate for AMA after MVP | Avoid provisioning and CPU tool-loop delays; preserve optional self-hosted workflow |
| Large durable queue, six+ lifecycle states, import/export, broad UI | Small P0: simple persisted job status, candidate/invalidated plus explicit fact update/remove | Time budget; richer jobs, exports, states and 12 specialized UIs post-hackathon |
| Entire raw history to a model vs small fixed context | Full normalized current session for FL; compact report and bounded retrieval of old evidence for agents | Preserve current feedback quality without loading years of data |
| Future research presented alongside MVP | Keep research document, briefly identify it as future in demo | Do not imply unbuilt features or institutional approval |
| Demo up to 2:50 | Target about 2 min; official site 2–3 min, reported PDF 2 min (not independently seen) | Conservative compliance |
| TTS tests | Preserve all tables/CSVs as reported; add separate memory tests | Distinguish benchmark evidence from proposed functionality |

### Clarification of "agent"

A role is not necessarily an agent because it invokes a model. FL is intentionally a single bounded generation step (read-only) unless future requirements justify more. AMA and UMA should make meaningful bounded choices about retention, retrieval, conflict and forgetting with permitted tools/proposals. Deterministic code must authenticate, compute statistics, validate mutations and commit. If implementation uses a single fixed classification call, describe that functionality honestly rather than claiming autonomous reasoning. Both agents may share an API provider or model, but have separate roles, permissions and traces; to demonstrate model portability run two actual configured model IDs on the same unchanged memory. Different models alone are not inter-agent sharing.

### Non-negotiable evidence integrity

Do not turn user self-reports into acoustically verified facts, generated prose into evidence, a raw score into a guaranteed phonetic diagnosis, or temporary goals into permanent preferences. Unnamed phoneme slots remain unnamed. All old test results still refer to synthetic inputs; no new runs were performed in this documentation revision.
