# References & Data Provenance — v0.5

[Documentation index](README.md) · [Evaluation](EVALUATION.md)

**Baseline date:** 29 December 2026 (IST), synced with `main` (`397ceef`). Service pricing, quotas, model catalogs, APIs, and institutional procedures can change — re-verify before deployment or participant data collection.

## Repository Artifacts

### Automated Tests, Simulations & Live LLM Checks
- `tests/test_backend_api.py` — **17/17 passing** deterministic unit/integration tests (mocked speech, LLM, and Supabase JWT verification).
- `tests/benchmark_memory_vs_nomemory.py` → [benchmarks/memory_vs_nomemory.json](benchmarks/memory_vs_nomemory.json), [benchmarks/memory_vs_nomemory.md](benchmarks/memory_vs_nomemory.md) — live 6-call FL comparison (`openrouter`, `nvidia/nemotron-3.5-super-vl:free`, `2026-12-28`, isolated temp DB, seeded synthetic payloads).
- `tests/run_3user_simulation.py` → `tests/sim_outputs/report.json` — multi-session 3-user simulation (`en-US`, `ko-KR`, `es-ES`, `402.7s`, `all_isolated: True`; local output dir contains gitignored SQLite DB).
- `tests/smoke_test_live_llms.py` — live smoke runner across `AMA`, `UMA`, `FL`, and `PG` using an isolated temp SQLite DB.

### Live Azure Speech Synthetic Benchmarks (Central India, `centralindia`)
- Scripts: `tests/pronunciation_helper.py`, `tests/test_pronunciation_en.py`, `tests/test_pronunciation_ko.py`, `tests/test_pronunciation_multilang.py`, `tests/test_pronunciation_scenarios.py`, `tests/test_scenarios_12lang.py`
- Compact JSON summaries: `docs/benchmarks/multilang_summary.json`, `docs/benchmarks/en_scenarios_summary.json`, `docs/benchmarks/scenarios_12lang_summary.json`
- Transcribed CSV tables: `docs/benchmarks/baseline_capabilities.csv`, `docs/benchmarks/scenario_scores.csv`, `docs/benchmarks/scenario_flags.csv` (all 60 rows of `scenario_scores.csv` verified against `scenarios_12lang_summary.json` with 0 mismatches)
- Raw per-locale JSON outputs are gitignored locally and can be regenerated with the scripts in `tests/`.

> All audio in the repository's speech benchmarks was synthesized with Azure Neural TTS / SSML. Human microphone cohort validation remains pending.

## Technical References

1. [Microsoft Learn: Pronunciation assessment](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment) — scripted assessment, grading scales, phoneme alphabets, syllable coverage, and single-shot vs. continuous recognition.
2. [Microsoft Learn: Language and voice support](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support) — official pronunciation assessment locale table (`fa-IR` and `ps-AF` treated as experimental in VoxTrace).
3. [Microsoft Learn: Speech service quotas and limits](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-services-quotas-and-limits) — quota and throttling behavior.
4. [Microsoft Learn: Speech-to-text data privacy and security](https://learn.microsoft.com/en-us/azure/ai-foundry/responsible-ai/speech-service/speech-to-text/data-privacy-security) — real-time processing vs. storage policies.
5. [OpenRouter rate limits and key quota](https://openrouter.ai/docs/api_reference/limits) — free-tier RPM/daily limits (20 RPM; 50/day below \$10 lifetime purchases, 1,000/day at \$10+).
6. [OpenRouter free models](https://openrouter.ai/collections/free-models) & [API authentication](https://openrouter.ai/docs/api_reference/authentication) — `:free` variants, keys, and credit caps.
7. [OpenRouter FAQ](https://openrouter.ai/docs/faq) — router vs. upstream provider privacy and logging policies.
8. [OpenAI API Reference: Chat Completions](https://platform.openai.com/docs/api-reference/chat) — `max_completion_tokens` and JSON mode used by `UMA` (`gpt-5.4-mini-2026-03-17`).
9. [Supabase Auth Reference](https://supabase.com/docs/reference/javascript/auth-api) — client sign-in/session handling and `/auth/v1/user` JWT verification endpoint.
10. [Ollama: Qwen3-4B Instruct](https://ollama.com/library/qwen3:4b-instruct), [FAQ](https://docs.ollama.com/faq), [Linux install](https://docs.ollama.com/linux) — deferred optional self-hosted AMA candidate.
11. [Microsoft Learn: Azure VM states and billing](https://learn.microsoft.com/en-us/azure/virtual-machines/states-billing), [Azure for Students](https://learn.microsoft.com/en-us/azure/education-hub/access-education-hub), [Pricing calculator](https://azure.microsoft.com/en-us/pricing/calculator/) — deferred VM cost reference.

## Hackathon & Institutional References

- [LearningPanda National AI Agents Hackathon](https://learningpanda.ai/hackathon) — PS08 requirements and demo guidelines.
- [JNU School of Language, Literature and Culture Studies (SLL&CS)](https://www.jnu.ac.in/sllcs), [JNU IERB](https://jnu.ac.in/ierb), and [EFLU Departments](https://www.efluniversity.ac.in/departments.php) — future research context only (no partnership or ethics approval claimed).
