# Benchmark Summaries

Compact JSON summaries of live Azure Speech (`centralindia`) synthetic TTS benchmark runs. Per-locale raw JSON outputs are gitignored locally and can be regenerated with the scripts in `tests/`.

- [multilang_summary.json](multilang_summary.json) — 10-language baseline capability check (scores, word scores, syllable/phoneme label coverage)
- [en_scenarios_summary.json](en_scenarios_summary.json) — English deep-dive scenarios (baseline, SSML phoneme distortion, wrong words, omission, insertion, slow pauses, 5× consistency)
- [scenarios_12lang_summary.json](scenarios_12lang_summary.json) — 12-language scenario suite summary (baseline, mispronunciation, omission, insertion, slow pauses, 5× consistency)

See [../EVALUATION.md](../EVALUATION.md) for the full analysis and limitations.
