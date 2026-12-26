# Benchmark Data (CSV & JSON)

Compact artifacts from live Azure Speech (`centralindia`) synthetic TTS benchmark runs. Per-locale raw JSON outputs are gitignored locally and can be regenerated with the scripts in `tests/`.

## JSON Summaries (direct script outputs)

- [multilang_summary.json](multilang_summary.json) — 10-language baseline capability check (scores, word scores, syllable/phoneme label coverage)
- [en_scenarios_summary.json](en_scenarios_summary.json) — English deep-dive scenarios (baseline, SSML phoneme distortion, wrong words, omission, insertion, slow pauses, 5× consistency)
- [scenarios_12lang_summary.json](scenarios_12lang_summary.json) — 12-language scenario suite summary (baseline, mispronunciation, omission, insertion, slow pauses, 5× consistency)

## CSV Tables (transcribed from benchmark reports)

- [baseline_capabilities.csv](baseline_capabilities.csv) — 12 baseline locale examples; separate capability experiment
- [scenario_scores.csv](scenario_scores.csv) — 60 rows (12 locales × 5 score conditions; verified 0 mismatches against `scenarios_12lang_summary.json`)
- [scenario_flags.csv](scenario_flags.csv) — 12 verdict rows and 5-run `PronScore` standard deviation

See [../EVALUATION.md](../EVALUATION.md) for test setup, experimental `fa-IR`/`ps-AF` status, label coverage interpretation, and limitations.
