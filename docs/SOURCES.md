# References and Data Provenance — v0.3

[Documentation index](README.md) · [Evaluation](EVALUATION.md)

**Baseline date:** 26 December 2026 (IST). Service pricing, quotas, model catalogs, APIs, and institutional procedures can change — re-verify before deployment or participant data collection.

## Repository Artifacts

- Live Azure Speech benchmark scripts: `tests/pronunciation_helper.py`, `tests/test_pronunciation_en.py`, `tests/test_pronunciation_ko.py`, `tests/test_pronunciation_multilang.py`, `tests/test_pronunciation_scenarios.py`, `tests/test_scenarios_12lang.py`
- Compact JSON summaries (direct outputs of the scripts above): `docs/benchmarks/multilang_summary.json`, `docs/benchmarks/en_scenarios_summary.json`, `docs/benchmarks/scenarios_12lang_summary.json`
- Transcribed CSV tables: `docs/benchmarks/baseline_capabilities.csv`, `docs/benchmarks/scenario_scores.csv`, `docs/benchmarks/scenario_flags.csv` (all 60 rows of `scenario_scores.csv` verified against `scenarios_12lang_summary.json` with zero mismatches)
- Raw per-locale JSON outputs are gitignored locally and can be regenerated with the scripts in `tests/`.

All benchmark audio in this repository was synthesized with Azure Neural TTS / SSML. Human microphone validation, multi-model switching tests, and memory deletion tests remain pending implementation.

## Technical References

1. [Microsoft Learn: Pronunciation assessment](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment) — scripted assessment, grading scales, phoneme alphabets, and syllable coverage.
2. [Microsoft Learn: Language and voice support](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support) — official pronunciation assessment locale table (`fa-IR` and `ps-AF` are treated as experimental in VoxTrace).
3. [Microsoft Learn: Speech service quotas and limits](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-services-quotas-and-limits) — quota and throttling behavior.
4. [Microsoft Learn: Speech-to-text data privacy and security](https://learn.microsoft.com/en-us/azure/ai-foundry/responsible-ai/speech-service/speech-to-text/data-privacy-security) — real-time processing vs. storage policies.
5. [Ollama: Qwen3-4B Instruct](https://ollama.com/library/qwen3:4b-instruct) — quantized model artifact sizing (~2.5 GB artifact, excluding runtime/KV cache/OS RAM).
6. [Ollama: Qwen3 model tags](https://registry.ollama.com/library/qwen3/tags) — alternate model sizes.
7. [Ollama FAQ](https://docs.ollama.com/faq) — concurrency, context-window sizing, and queueing.
8. [Ollama Linux installation](https://docs.ollama.com/linux) — Linux installation and service configuration.
9. [Microsoft Learn: Azure VM states and billing](https://learn.microsoft.com/en-us/azure/virtual-machines/states-billing) — stopped vs. deallocated billing behavior.
10. [Microsoft Learn: Azure for Students](https://learn.microsoft.com/en-us/azure/education-hub/access-education-hub) — student credit terms and eligibility.
11. [Azure pricing calculator](https://azure.microsoft.com/en-us/pricing/calculator/) — live meter estimation prior to provisioning.
12. [OpenRouter rate limits and key quota](https://openrouter.ai/docs/api_reference/limits) — free-tier RPM/daily limits (20 RPM; 50/day below \$10 lifetime purchases, 1,000/day at \$10+).
13. [OpenRouter free models](https://openrouter.ai/collections/free-models) — free model variants and shared allowance behavior.
14. [OpenRouter API authentication](https://openrouter.ai/docs/api_reference/authentication) — server-side API keys and credit caps.
15. [OpenRouter function calling](https://openrouter.ai/docs/guides/features/tool-calling) — model tool-calling support and client-side execution.
16. [OpenRouter FAQ](https://openrouter.ai/docs/faq) — router vs. upstream provider privacy and logging policies.

## Hackathon and Institutional References

- [LearningPanda National AI Agents Hackathon](https://learningpanda.ai/hackathon) — PS08 requirements, submission deadline (27 December 2026, 11:59 PM IST), and demo guidelines.
- [JNU School of Language, Literature and Culture Studies (SLL&CS)](https://www.jnu.ac.in/sllcs) — future research context.
- [JNU Institutional Ethics Review Board (IERB)](https://jnu.ac.in/ierb) and [IERB SOP](https://www.jnu.ac.in/sites/default/files/SOP.pdf) — human-subjects ethics process for any future pilot.
- [EFLU Departments](https://www.efluniversity.ac.in/departments.php) and [Hyderabad Campus](https://efluniversity.ac.in/hyderabad.php) — future research context (no partnership or approval implied).
