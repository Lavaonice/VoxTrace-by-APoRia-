# Evaluation: Benchmarks, Automated Tests & Validation Status — v0.5

[Documentation index](README.md) · [Speech assessment](SPEECH_ASSESSMENT.md) · [Sources](SOURCES.md)

**Evidence status (29 December 2026, `main` @ `397ceef`):** This repo contains **four** distinct verification layers — keep them separate:
1. **Live Azure Speech 12-language synthetic benchmarks** (`centralindia`, Azure Neural TTS / SSML audio — **not** real human learner speech), preserved in [benchmarks/](benchmarks/).
2. **Live FL `memory_backed` vs. `no_memory` OpenRouter benchmark** (`tests/benchmark_memory_vs_nomemory.py` → [benchmarks/memory_vs_nomemory.md](benchmarks/memory_vs_nomemory.md) & `.json`, 6 live calls on `nvidia/nemotron-3.5-super-vl:free`, isolated temp DB, `$0` cost).
3. **3-user synthetic end-to-end simulation** (`tests/run_3user_simulation.py` → `tests/sim_outputs/report.json`, 402.7s across `en-US`, `ko-KR`, `es-ES`, `all_isolated: True`).
4. **Automated deterministic backend suite** (`tests/test_backend_api.py`, **17/17 passing**, mocked speech/LLM/Supabase verification).

## 1. Test configuration and artifacts

- Region: centralindia; HundredMark; Phoneme granularity; enable_miscue=True; default alphabet/SAPI unless specified.
- Scripted assessment with known reference text; Azure Neural TTS audio as controlled input.
- Initial English and Korean tests plus a 10-locale coverage test (12 total) and an IPA follow-up on 11 locales.
- Separate scenario suite: baseline control, altered-pronunciation stress case, omission, insertion, slow/paused speech and five repeated scores for consistency. The original report called these "5 scenarios"; it includes baseline plus five evaluation dimensions.
- Real microphone tests, memory model switching, correction/deletion and deployed load tests were not completed in these runs.

Repository scripts and committed summaries:
- `tests/pronunciation_helper.py`
- `tests/test_pronunciation_en.py`, `tests/test_pronunciation_ko.py` (local raw outputs gitignored: `tests/sample_output_en.json`, `tests/sample_output_ko.json`)
- `tests/test_pronunciation_multilang.py` → [benchmarks/multilang_summary.json](benchmarks/multilang_summary.json) (raw JSONs gitignored in `tests/multilang_outputs/`)
- `tests/test_pronunciation_scenarios.py` → [benchmarks/en_scenarios_summary.json](benchmarks/en_scenarios_summary.json) (raw JSONs gitignored in `tests/scenario_outputs/`)
- `tests/test_scenarios_12lang.py` → [benchmarks/scenarios_12lang_summary.json](benchmarks/scenarios_12lang_summary.json) (raw JSONs gitignored in `tests/scenario_outputs_12lang/`)
- Transcribed CSV tables: [benchmarks/baseline_capabilities.csv](benchmarks/baseline_capabilities.csv), [benchmarks/scenario_scores.csv](benchmarks/scenario_scores.csv), [benchmarks/scenario_flags.csv](benchmarks/scenario_flags.csv)

English deep-dive (`tests/test_pronunciation_scenarios.py`) additionally confirmed:
- SSML `<phoneme>` distortion on `education` dropped its score `88.0 → 6.0` (`ErrorType: "Mispronunciation"`).
- 1.2–1.5s pauses at `-40%` rate dropped `FluencyScore` `99.0 → 56.0` (and caused a false-positive `Mispronunciation` on `education` at `53.0`).
- Even 3 extra words (`completely and rapidly`) did not emit `ErrorType: "Insertion"` (`FluencyScore` `99.0 → 71.0`, `is` dropped `97.0 → 59.0`).

Commands:
```powershell
python -X utf8 tests/test_pronunciation_en.py
python -X utf8 tests/test_pronunciation_ko.py
python -X utf8 tests/test_pronunciation_en.py --mode synth
python -X utf8 tests/test_pronunciation_ko.py --mode synth
python -X utf8 tests/test_pronunciation_en.py --mode file --file path/to/audio.wav
python -X utf8 tests/test_pronunciation_multilang.py
python -X utf8 tests/test_pronunciation_multilang.py zh-CN fa-IR ps-AF
```

Run the scenario script only after checking its actual CLI and estimated cost. Never commit a real key. The original Korean synth runner reportedly fixed a Windows PermissionError by releasing recognizer and audio configuration before removing a temporary WAV. Confirm with clean environment execution.

## 2. Initial English and Korean results

| Locale | Reference | TTS voice | Acc | Flu | Cmp | Pron | SNR dB |
|---|---|---|---:|---:|---:|---:|---:|
| en-US | Artificial intelligence is transforming education. | AvaNeural | 95.0 | 99.0 | 100.0 | 96.8 | 34.8 |
| ko-KR | 안녕하세요, 만나서 반갑습니다. | SunHiNeural | 84.0 | 99.0 | 100.0 | 90.2 | 44.7 |

English returned populated syllable and phoneme names. Korean returned timing and scores for 28 unnamed phoneme slots (9/6/13 across the three words), with five unnamed syllable entries associated with 반갑습니다 and empty arrays on the other two words. Do not equate their samples' aggregate scores with relative language difficulty or true learner proficiency.

## 3. Multilingual baseline capability experiment (default alphabet)

The ten-language test plus English and Korean references gave the following values. This is a different experiment from the later scenario control; do not merge the slightly different baselines.

| Locale | TTS voice | Acc | Flu | Cmp | Pron | ASR conf | SNR dB | Words | Syllables key | Grapheme labels | Syllable labels | Phoneme labels |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|---|---|---|
| en-US | AvaNeural | 95 | 99 | 100 | 96.8 | .994 | 34.8 | 5 | yes | 16/16 | 16/16 | 40/40 |
| ko-KR | SunHiNeural | 84 | 99 | 100 | 90.2 | .980 | 44.7 | 3 | yes | 0/5 | 0/5 | 0/28 |
| zh-CN | XiaoxiaoNeural | 95 | 99 | 100 | 96.8 | .972 | 45.4 | 5 | yes | 7/7 | 0/7 | 8/8 |
| ja-JP | NanamiNeural | 88 | 99 | 100 | 92.6 | .924 | 46.8 | 6 | yes | 0/11 | 0/11 | 0/21 |
| fr-FR | DeniseNeural | 93 | 98 | 100 | 95.4 | .924 | 42.2 | 6 | yes | 7/9 | 0/9 | 0/27 |
| de-DE | KatjaNeural | 94 | 99 | 100 | 96.2 | .975 | 41.0 | 5 | yes | 10/10 | 0/10 | 0/26 |
| es-ES | ElviraNeural | 96 | 98 | 100 | 97.2 | .968 | 37.7 | 5 | yes | 11/11 | 0/11 | 0/23 |
| ru-RU | SvetlanaNeural | 100 | 99 | 100 | 99.4 | .988 | 39.0 | 4 | no | N/A | N/A | 0/29 |
| fa-IR* | DilaraNeural | 74 | 98 | 83 | 80.6 | .929 | 35.4 | 6 | no | N/A | N/A | 0/23 |
| ar-SA | ZariyahNeural | 100 | 97 | 100 | 98.2 | .964 | 41.9 | 3 | yes | 0/3 | 0/3 | 0/17 |
| ps-AF* | LatifaNeural | 100 | 100 | 100 | 100.0 | .592 | 38.5 | 7 | no | N/A | N/A | 0/31 |
| hi-IN | SwaraNeural | 97 | 95 | 100 | 96.4 | .961 | 43.8 | 5 | yes | 0/9 | 0/9 | 0/24 |

\* Persian/Pashto are experimental observations, not documented official pronunciation-assessment support in the locale list checked. "0/21" means 21 returned slots, zero usable text labels. N/A indicates absent Syllables key.

### Per-language reference and observations

| Locale | Reference sentence | Duration reported | Salient observation |
|---|---|---:|---|
| en-US | Artificial intelligence is transforming education. | Not supplied | 40 named phoneme slots |
| ko-KR | 안녕하세요, 만나서 반갑습니다. | Not supplied | Three word tokens, 28 unnamed slots |
| zh-CN | 你好，很高兴认识你。 | 1950 ms | Tone-numbered pinyin provider labels such as ni 3 and hao 3; mixed character fragments |
| ja-JP | こんにちは、はじめまして。 | 2040 ms | Tokens こんに / ち / は / はじめ / まし / て; punctuation reformatted |
| fr-FR | Bonjour, ravi de faire votre connaissance. | 2700 ms | Written fragments bon, jour, ra, vi, not named phonemes |
| de-DE | Hallo, freut mich, Sie kennenzulernen. | 2830 ms | Written fragments hal, lo, freut; no named phonemes |
| es-ES | Hola, mucho gusto en conocerte. | 2030 ms | Written fragments ho, la, mu, cho; no named phonemes |
| ru-RU | Привет, очень приятно познакомиться. | 2290 ms | No Syllables key |
| fa-IR | سلام، از آشنایی با شما خوشوقتم. | 1730 ms | Opening سلام، omitted even in synthetic control; missing word accuracy/timing |
| ar-SA | مرحباً، تشرفت بمعرفتك. | 2670 ms | Unnamed subwords |
| ps-AF | سلام، ستاسو سره په لیدو خوښ شوم. | 1870 ms | Confidence .592 despite aggregate pron score 100; punctuation attached |
| hi-IN | नमस्ते, आपसे मिलकर खुशी हुई। | 2720 ms | Punctuation attached to last word, timed unnamed subwords |

### IPA follow-up

The uploaded report says that rerunning 11 locales (ten additional + Korean) with phonemeAlphabet=IPA did not populate missing labels; Mandarin actually lost the previously returned named phonemes (reported 8/8 to 0/0). Keep the default alphabet initially. Note: 0/0 is as reported, not a verified absence of every possible timing slot. Official named phoneme support differs by locale/alphabet.

## 4. Scenario test matrix (separate suite)

| Locale | Altered-pronunciation case | Omission | Insertion flag | Slow/pauses fluency | 5-run PronScore SD |
|---|---|---|---|---|---:|
| en-US | PASS (2 Mispron) | PASS (transforming) | NO (96.8→89.8 pron) | 99→58, -41 | 0.0 |
| ko-KR | PASS (2 Mispron) | PASS (만나서) | NO (90.2→82.0) | 99→71, -28 | 0.0 |
| zh-CN | PASS (Mispron + Omit) | PASS (高兴) | NO (96.8→88.4) | 99→53, -46 | 0.0 |
| ja-JP | PASS (Mispron + Omit + Ins) | PASS (はじめ) | PARTIAL (こんにちは) | 99→65, -34 | 0.0 |
| fr-FR | PARTIAL (Omit + Ins; no Mispron) | PASS (faire) | NO (ravi Mispron) | 98→47, -51 | 0.0 |
| de-DE | PASS (3 Mispron) | PASS (freut) | NO (freut Mispron) | 99→56, -43 | 0.0 |
| es-ES | PASS (2 Mispron) | PASS (gusto) | NO (97.2→86.2) | 98→48, -50 | 0.0 |
| ru-RU | PASS (3 Mispron) | PASS (приятно) | NO (99.4→93.0) | 99→54, -45 | 0.0 |
| fa-IR* | PASS (2 Mispron) | PASS (آشنایی) | PARTIAL (از) | 98→40, -58 | 0.0 |
| ar-SA | WEAK (Acc 100→90; no flag) | PASS (تشرفت) | PARTIAL (مرحباً) | 97→69, -28 | 0.0 |
| ps-AF* | PARTIAL (Omit + Ins; no Mispron) | PASS (لیدو) | NO (100→99.4) | 100→42, -58 | 0.0 |
| hi-IN | PASS (2 Mispron) | PASS (मिलकर) | NO (96.4→91.0) | 95→46, -49 | 0.0 |

All 12 omission and slow/pauses cases were classified PASS in the supplied report; repeat consistency PASS in each. Altered pronunciation: 9 full, 2 partial, 1 weak (11/12 with some flag, not 11 exact mispronunciation detections). Insertion: 3/12 emitted flag, 0/12 correctly isolated according to the report.

## 5. Full scenario score matrix

Each cell is Accuracy / Fluency / Completeness / PronScore; baseline here is scenario-suite control, not the capability experiment.

| Locale | Baseline | Altered pronunciation | Omission | Insertion | Slow + pauses |
|---|---|---|---|---|---|
| en-US | 95 / 99 / 100 / 96.8 | 53 / 99 / 60 / 63.6 | 75 / 99 / 80 / 80.8 | 86 / 91 / 100 / 89.8 | 76 / 58 / 100 / 70.0 |
| ko-KR | 84 / 99 / 100 / 90.2 | 42 / 96 / 33 / 47.4 | 50 / 99 / 67 / 63.2 | 74 / 88 / 100 / 82.0 | 77 / 71 / 100 / 78.0 |
| zh-CN | 95 / 99 / 100 / 96.8 | 57 / 82 / 60 / 62.6 | 74 / 99 / 80 / 80.2 | 93 / 83 / 100 / 88.4 | 86 / 53 / 100 / 69.0 |
| ja-JP | 86 / 99 / 100 / 91.4 | 66 / 74 / 67 / 67.8 | 75 / 99 / 83 / 81.4 | 77 / 45 / 83 / 59.0 | 83 / 65 / 100 / 75.6 |
| fr-FR | 94 / 98 / 100 / 96.0 | 59 / 73 / 67 / 63.4 | 75 / 98 / 83 / 81.2 | 88 / 92 / 83 / 85.8 | 83 / 47 / 100 / 64.8 |
| de-DE | 94 / 99 / 100 / 96.2 | 44 / 54 / 40 / 43.6 | 75 / 98 / 80 / 80.6 | 86 / 75 / 80 / 78.2 | 90 / 56 / 100 / 71.6 |
| es-ES | 96 / 98 / 100 / 97.2 | 68 / 85 / 60 / 66.6 | 76 / 98 / 80 / 81.2 | 91 / 80 / 100 / 86.2 | 96 / 48 / 100 / 68.0 |
| ru-RU | 100 / 99 / 100 / 99.4 | 57 / 27 / 25 / 31.8 | 75 / 97 / 75 / 79.4 | 95 / 90 / 100 / 93.0 | 100 / 54 / 100 / 72.4 |
| fa-IR | 73 / 98 / 83 / 80.0 | 49 / 48 / 50 / 48.6 | 55 / 84 / 50 / 57.8 | 77 / 94 / 83 / 81.6 | 90 / 40 / 83 / 58.6 |
| ar-SA | 100 / 97 / 100 / 98.2 | 90 / 96 / 100 / 93.2 | 67 / 99 / 67 / 73.4 | 100 / 80 / 100 / 88.0 | 100 / 69 / 100 / 81.4 |
| ps-AF | 100 / 100 / 100 / 100.0 | 71 / 82 / 71 / 73.2 | 85 / 100 / 86 / 88.2 | 100 / 99 / 100 / 99.4 | 100 / 42 / 100 / 65.2 |
| hi-IN | 97 / 95 / 100 / 96.4 | 64 / 65 / 60 / 61.8 | 79 / 93 / 80 / 82.0 | 94 / 87 / 100 / 91.0 | 98 / 46 / 100 / 67.2 |

## 6. Derived findings and decision implications

| Finding | Interpretation | Design change |
|---|---|---|
| 12/12 omission cases passed | Sensitivity on very limited synthetic cases | Support omitted-word UI, no assumption of real-world recall |
| 12/12 fluency drops | Range 28–58 points, mean 44.25 points (computed from listed values) | Track pauses/fluency on comparable anchors; avoid conflating slow speech with incorrect pronunciation |
| 12/12 same reported PronScore SD 0.0 | Repeatability for tested inputs, not overall measurement reliability or reproducibility over time | Preserve setup; repeat with real speakers and multiple devices |
| 9 full + 2 partial + 1 weak altered-pronunciation | Some stress variants changed reference wording, not just articulation | Use actual elicited pronunciation errors and human labels before claims |
| 3 insertion flags, none exact | Provider insertion labels unreliable here | Add independent textual alignment candidates; evaluate false positives |
| fa-IR insertion control pron 80.0→81.6 | A perturbed sample can score higher; clean Persian control already incomplete | Store baseline issues; test lead-in padding and VAD hypothesis; do not silently discard |
| ps-AF confidence pinned .592 | Score and ASR confidence not interchangeable | Don't hard gate with global confidence threshold; experimental |
| ar-SA altered phrase led Acc 100→90 with no flag | Possible insensitivity to word substitutions in this specific sample | Compare transcripts/controls; avoid parity claims |
| Slow scenario false Mispron mostly absent except fa-IR | Provider response may still lower accuracy (en-US, ko-KR, zh-CN, fr-FR) | Separate accuracy and fluency; handle outlier/quality |

Different baseline values in capability vs scenario suite include Japanese (92.6 vs 91.4), French (95.4 vs 96.0) and Persian (80.6 vs 80.0). They are separate reported experiments; reasons for differences are not verified. Do not average them as if a unified dataset.

## 7. Limitations

- Tiny number of passages/voices per locale and synthetic TTS audio, not diverse human proficiency/accent data.
- Altered words/synthetic inputs are not equivalent to verified phoneme errors. No independent ground truth or sensitivity/specificity estimates.
- No validated real-time throughput, agent quality, usability, memory persistence, device variability, fairness or cost benchmarks yet.
- Scores across languages and prompts cannot directly establish comparative difficulty or accuracy.
- Official support and service response schema may change; treat observed experimental response behavior as non-guaranteed.
- Precision of provided rounding and standard deviation formula not independently verified; exact-input repeatability cannot establish test-retest human reliability.
- Persian clipping/VAD explanation is a hypothesis, not confirmed. Pashto confidence behavior may vary.
- Reported outputs may include transcription/segmentation errors; no raw file inspection here.

## 8. Implemented Automated Tests & Live Benchmarks (v0.5)

### 8A. Automated Backend Suite (`tests/test_backend_api.py`) — **17/17 Passing**
Run via `python -X utf8 tests/test_backend_api.py` (deterministic mocked speech, LLM, and Supabase HTTP verification on isolated temp SQLite DBs):
1. `test_healthz_and_locales` — `/healthz` leaks no secrets; 12 locales with `experimental`/`named_phonemes` flags.
2. `test_normalizer_null_vs_zero_omission_and_alignment` — `None` vs `0.0`, unnamed slots, malformed status, `difflib` insertion alignment.
3. `test_persistence_across_restart` — fresh FastAPI app on same SQLite DB retains `explanation_language` and assessments.
4. `test_idempotency` — duplicate `Idempotency-Key` replays cached assessment without re-calling Azure.
5. `test_ama_hypothesis_with_counter_evidence_and_uma_full_lifecycle` — support + refute evidence, `memory_backed` vs `no_memory` FL, bidirectional sharing, +8d expiry, supersession, dispute, chatter no-op, ambiguous forget clarification, prompt injection rejection.
6. `test_model_switch_portability` — allowlist enforcement, cross-model & cross-provider FL switch over unchanged revision, PG generation & cross-user isolation.
7. `test_delete_memory_fences_stale_job_and_invalidates_feedback` — hard delete, feedback invalidation & redaction, UMA `AND invalidated = 0` leak guard, tombstone replay fence.
8. `test_optimistic_concurrency_conflict` — stale `expected_revision` raises `RevisionConflictError`.
9. `test_two_user_isolation_and_account_delete` — cross-user `404`s and cascading `DELETE /api/v1/me/account`.
10. `test_ama_loop_enforces_inspection_before_citing_evidence` — rejects uninspected IDs until `get_history` runs; aggregates token usage.
11. `test_uma_receives_feedback_text_and_validates_fact_keys` — rejects unlisted canonical keys with `clarification`.
12. `test_uma_fallback_dispute_clarifies_when_multiple_hypotheses` — single-target dispute vs multi-target clarification.
13. `test_supabase_auth_me_and_jwt_verification` — dev header, `401` missing/invalid, valid Bearer overrides `X-User-Id`, 60s SHA-256 cache (`mock_get.call_count == 1`).
14. `test_deleted_hypothesis_not_recreated_from_old_evidence` — blocks pre-deletion evidence resurrection; allows genuinely new post-deletion evidence.
15. `test_blank_env_vars_fall_back_to_defaults` — blank/whitespace env vars fall back safely via `_env_*` helpers.
16. `test_pg_retries_paid_fallback_then_returns_503_without_hardcoded_passage` — single paid retry on primary failure; HTTP `503` if both fail.
17. `test_uma_coach_chat_5_turns_and_silent_memory_extraction` — silent persistence, no `model_id`/`revision` leaked, 5-turn hard cap with zero extra LLM calls, `503` when unconfigured.

### 8B. Live FL Memory-Backed vs. Memory-Free Benchmark
Full output: [benchmarks/memory_vs_nomemory.md](benchmarks/memory_vs_nomemory.md) & [benchmarks/memory_vs_nomemory.json](benchmarks/memory_vs_nomemory.json) (`tests/benchmark_memory_vs_nomemory.py`, generated `2026-12-28`, OpenRouter `nvidia/nemotron-3.5-super-vl:free`, `$0` cost, isolated temp DB, **seeded synthetic assessment payloads**).

| Scenario | Locale | Mode | Refs | Honors Lang (heuristic) | Mentions Goal | Mentions History | Tokens | Latency (ms) |
| --- | --- | --- | ---: | :---: | :---: | :---: | ---: | ---: |
| `en_integrity_hindi_goal` | `en-US` | `memory_backed` | 3 | yes | yes | yes | 1591 | 7353.2 |
| `en_integrity_hindi_goal` | `en-US` | `no_memory` | 0 | no | yes | no | 888 | 5119.1 |
| `ko_mannaseo_pacing_goal` | `ko-KR` | `memory_backed` | 3 | yes | yes | yes | 1328 | 4138.2 |
| `ko_mannaseo_pacing_goal` | `ko-KR` | `no_memory` | 0 | yes | no | no | 734 | 8850.4 |
| `hi_ucharan_pronunciation_goal` | `hi-IN` | `memory_backed` | 3 | no* | yes | yes | 1515 | 4348.4 |
| `hi_ucharan_pronunciation_goal` | `hi-IN` | `no_memory` | 0 | no* | yes | no | 1013 | 5339.6 |

\* **Heuristic note:** In `hi_ucharan_pronunciation_goal`, the automated Devanagari script check flagged `memory_backed` as `no` solely because the English reply quoted the Hindi target word `'उच्चारण'`. Manual inspection confirms **3/3 `memory_backed` replies honored `explanation_language`** (vs. 0/3 `no_memory` replies matching the requested override).

### 8C. 3-User Synthetic Simulation (`tests/run_3user_simulation.py`)
Ran across 3 isolated users (`en-US`, `ko-KR`, `es-ES`) in `402.7s` (`tests/sim_outputs/report.json`):
- Models during that run: `AMA=openrouter/nvidia/nemotron-3-ultra-550b-a55b`, `UMA=openai/gpt-5.4-mini-2026-03-17`, `FL=openrouter/google/gemma-4-31b-it`, `PG=openrouter/google/gemma-4-26b-a4b-it`.
- `isolation_audit`: all cross-user session reads returned `404`, `carlos_reads_alice_en_memory_facts: 0`, **`all_isolated: True`**.

### 8D. Live Observed Defects (28–29 Dec 2026)
- **Azure single-shot >~30s truncation:** In `backend/voxtrace.db`, recordings past ~30s hit `recognize_once_async()`'s single-shot cutoff (`30.37s`, `31.10s`, `30.43s`), causing trailing `Omission` flags and lowered completeness (`62.0`, `77.0`, `86.0`). See [SPEECH_ASSESSMENT.md](SPEECH_ASSESSMENT.md).
- **PG word-count under-generation:** `nvidia/nemotron-3.5-lightning:free` averaged `15.8` words in DB (`n=12`, min `9`, max `39`) and returned `18` words for a `target=36` clean live test. See [AGENT_DESIGN.md](AGENT_DESIGN.md).

## 9. Updated Validation Matrix (Status as of v0.5)

| ID | Test / Scenario | Current Status (`main` @ `397ceef`) |
| --- | --- | --- |
| S01 | Synthetic happy path across 12 locales | **Verified live (synthetic TTS)** in `docs/benchmarks/` |
| S02 | Missing `NBest`, no speech, omission fields, malformed JSON | **Automated pass** (`test_normalizer_null_vs_zero_omission_and_alignment`) |
| S03 | Insertion alignment (`transcript_alignment`) | **Automated pass** (`difflib` unit check); human-labeled FP/FN eval pending |
| S04 | Real human mic & >30s passages | **Partial / active bug:** works for <~30s; `recognize_once_async()` truncates >~30s |
| M01 / R01 | Persistence across backend restart | **Automated pass** (`test_persistence_across_restart`) |
| M02 / R12 | Two-user isolation & negative auth | **Automated pass** (`test_two_user_isolation_and_account_delete`) + 3-user sim (`all_isolated: True`) |
| M03 / R14 | Idempotency & optimistic revision CAS conflict | **Automated pass** (`test_idempotency`, `test_optimistic_concurrency_conflict`) |
| M04 / R10 | Model/provider switch portability | **Mock-tested** (`test_model_switch_portability`); **reproducible live 2-model artifact pending** |
| M05 / R11 | Deletion, invalidated feedback redaction, anti-resurrection | **Automated pass** (tests #7 & #14) |
| M06 | Retrieval precision@k / recall@k benchmark | **Pending** (evaluation script not yet written) |
| R02–R09, R16 | AMA inspect loop, UMA lifecycle, bidirectional sharing, disputes | **Automated pass** (mocked/scripted tests #5, #10, #11, #12, #17) + live smoke checks |
| R13 | `memory_backed` vs `no_memory` FL comparison | **Live benchmarked** ([benchmarks/memory_vs_nomemory.md](benchmarks/memory_vs_nomemory.md), 6 calls) |
| R15 | LLM failures / paid fallback / `503` behavior | **Automated pass** (tests #16 & #17); session chunking for very large sessions not built |
| L01 / C01 | Multi-client concurrency load & billing benchmark | **Pending** |
| R01 (Research) | Ethics-approved human learner validation | **Future (not started)** |

