# Source notes and provenance — v0.3

[Documentation index](README.md) · [Evaluation](EVALUATION.md)

Document baseline: 26 December 2026 (IST). Technical specifications were consulted during preparation; service prices, quotas, models, APIs and institutional procedures can change. Recheck before deployment or data collection.

## Team-provided inputs

- Uploaded root `README.md`: initial project brief, PS08 interpretation, planned features, proposed workflow, AI disclosure and stated submission checklist.
- Uploaded `Pasted text.txt`: detailed reported Azure live multilingual TTS tests, baseline scores, locale coverage, IPA follow-up, reference sentences and parsing implications.
- Conversation: supplied live English/Korean test results and twelve-language scenario score and flag matrices; prior status of real microphone, model switching and deletion; Azure portal images showing current proposed VM size and monthly estimate; discussion of Qwen, persistent memory, concurrency, JNU/EFLU ambition.
- Third-party review supplied by user (Claude): scope too big for deadline; conversation extraction and explicit authorized multi-agent sharing missing; suggested hosted models, smaller lifecycle and demo. User clarified final three-role architecture, including full-session feedback and natural reply updating shared memory.
- Screenshot of local `docs/` folder: ARCHITECTURE.md, EVALUATION.md, MEMORY_DESIGN.md existed, contents not supplied. This package supplies expanded proposed replacements and additional docs, not a direct edit to local repository.
- Reported test scripts/raw files are referenced by relative paths in EVALUATION.md. Raw files were not available to this author, and no tests were re-run during documentation. CSV files in benchmarks/ are transcriptions of supplied reported results, not original Azure outputs.

## Technical references

1. [Microsoft Learn: pronunciation assessment](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment) — score and feature guidance, scripted assessment, phoneme name/alphabet and syllable coverage. Named phoneme support and grouping are narrower than successful score responses.
2. [Microsoft Learn: language/voice support](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support) — check pronunciation assessment locale list separately from Speech-to-text/TTS; fa-IR and ps-AF are experimental in this project based on reported results.
3. [Microsoft Learn: Speech service quotas and limits](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-services-quotas-and-limits) — quota and throttling guidance, not a guarantee of application throughput.
4. [Microsoft Learn: Speech-to-text data privacy/security](https://learn.microsoft.com/en-us/azure/ai-foundry/responsible-ai/speech-service/speech-to-text/data-privacy-security) — distinction between real-time assessment processing and service/customer storage.
5. [Ollama model registry: Qwen3-4B Instruct](https://ollama.com/library/qwen3:4b-instruct) — quantized artifact around 2.5 GB, not total memory.
6. [Ollama Qwen3 model tags](https://registry.ollama.com/library/qwen3/tags) — alternate candidate sizes; verify artifact version/digest on actual VM.
7. [Ollama local FAQ](https://docs.ollama.com/faq) — concurrency, context-window sizing and queue behavior.
8. [Ollama Linux documentation](https://docs.ollama.com/linux) — check actual installation instructions and service configuration.
9. [Microsoft Learn: Azure VM states and billing](https://learn.microsoft.com/en-us/azure/virtual-machines/states-billing) — deallocation distinction and remaining resource costs.
10. [Microsoft Learn: Azure for Students](https://learn.microsoft.com/en-us/azure/education-hub/access-education-hub) — student credit program and eligibility; actual balance, offer and availability must be confirmed in account.
11. [Azure pricing calculator](https://azure.microsoft.com/en-us/pricing/calculator/) — estimate actual meters before provisioning; the price table in docs uses user's screenshot, not live calculator.

12. [OpenRouter rate limits and key quota](https://openrouter.ai/docs/api_reference/limits) — 20 RPM / 50 daily free calls under purchase threshold and 1,000 daily with $10 lifetime purchases (current rounding note); actual account and endpoint must be checked.
13. [OpenRouter free models](https://openrouter.ai/collections/free-models) — current free variants, shared allowance and failed requests counted, provider capacity may differ.
14. [OpenRouter API authentication](https://openrouter.ai/docs/api_reference/authentication) — server-side keys and credit cap.
15. [OpenRouter function calling](https://openrouter.ai/docs/guides/features/tool-calling) — verify actual model support and use scoped client-side tool execution.
16. [OpenRouter FAQ](https://openrouter.ai/docs/faq) — router vs provider policies and data handling; check current provider settings before sending real learner data.

## Hackathon and institutional references

- [LearningPanda National AI Agents Hackathon](https://learningpanda.ai/hackathon) — public PS08 criteria checked again during v0.3 revision. Official site lists 27 December 2026, 11:59 PM IST and 2–3 minute video; Claude reported a PDF saying 2 minutes, PDF not supplied/verified. Aim approximately 2 minutes and confirm final portal rules.
- [JNU SLL&CS](https://www.jnu.ac.in/sllcs) — relevant centers/language programs.
- [JNU Institutional Ethics Review Board](https://jnu.ac.in/ierb) and [JNU IERB SOP](https://www.jnu.ac.in/sites/default/files/SOP.pdf) — confirms institutional review processes; verify current supervisor/undergraduate submission route and relevant requirements.
- [EFLU departments](https://www.efluniversity.ac.in/departments.php) — relevant language, phonetics and computational linguistics departments; no partnership assumed.
- [EFLU Hyderabad campus](https://efluniversity.ac.in/hyderabad.php) — campus/program context; verify intended program/campus and permissions.

## Interpretation and decisions

- Revised agreed plan: FastAPI + external Postgres and OpenRouter first, two memory-management agents (AMA, UMA), one distinct read-only feedback LLM (FL), shared scoped/versioned profile, minimal task status, session-level full normalized current evidence + compact history for FL. Optional later D2s_v5/Qwen AMA, 4K context trial, richer job queues, export/import and research pilot. These are design decisions, not implemented or measured outcomes. The $100 Azure and >$10 OpenRouter amounts are user-reported and actual availability/balance not verified.
- Numeric thresholds, proposed timeboxes and enrollment/cost estimates are illustrative and subject to team confirmation and actual validation.
- Official named phoneme support, provider observed labels and inferred/expected features are distinct. No sound-level claim for unlabeled entries without validated evidence.
- Real learner performance, concurrency and model quality remain untested in supplied materials. Use independent human validation and proper permissions before research.
- ChatGPT generated and organized these docs from the team's supplied brief, benchmark report, discussions and technical references. The team should verify the content, mark implementation status truthfully, and disclose AI development assistance as required.

