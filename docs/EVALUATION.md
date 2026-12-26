# Evaluation: reported results and revised v0.3 validation plan

[Documentation index](README.md) · [Speech assessment](SPEECH_ASSESSMENT.md) · [Sources](SOURCES.md)

**Evidence status:** These results were produced from live calls against the Azure Speech resource in Central India (`centralindia`). Runnable scripts are committed in `tests/`, and compact JSON summaries plus benchmark CSVs are committed in `docs/benchmarks/` (all 60 rows of `scenario_scores.csv` match `scenarios_12lang_summary.json` with zero mismatches). Per-locale raw JSON outputs are gitignored locally and can be regenerated with the test scripts. All audio here was synthesized using Azure Neural TTS or manipulated/altered synthetic input, NOT real learner microphone speech.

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

## 8. Existing validation plan (still relevant; see revised MVP tests below)

| ID | Test | Pass criterion (proposed) | Status |
|---|---|---|---|
| S01 | Synthetic happy path across selected locales | Correct success parse; score/label coverage recorded | Reported live tests |
| S02 | Missing NBest, empty/no speech, omission fields, malformed JSON | No crash or fabricated metric | To implement |
| S03 | Insertion alignment | Compare reference and transcript, report candidate and uncertainty; test against labeled synthetic cases | Proposed |
| S04 | Human mic and recorded file | Successful authorized attempts on real devices; no clipping or crash | Not yet done |
| M01 | Persistence and long history | Restart API, recover expected older evidence by feature | Proposed |
| M02 | Two users concurrently | Exact ownership for DB, API, tool results and exports; zero cross-user leaks | Proposed |
| M03 | Conflict and duplicates | Repeated identical key doesn't duplicate records; stale write cannot overwrite correction | Proposed |
| M04 | Portability | Same authorized snapshot visible after actual model change; no lost valid events | Not implemented per supplied report |
| M05 | Memory correction/deletion | Invalidated item excluded immediately; pending jobs and derived caches cannot resurrect it | Not implemented per supplied report |
| M06 | Old and contradictory retrieval | Hand-labeled relevant old + refuting items returned under context cap | Proposed |
| A01 | Agent quality and valid tools | Different actions for different evidence; unsupported claim/tool rejected | Proposed |
| A02 | Failover | Speech assessment remains visible; fallback explicitly labeled | Proposed |
| L01 | Concurrency & load | No crash, OOM, leaks or silent errors at tested loads; record P50/P95 and queue time | Proposed |
| C01 | Cost and usage | Measured actual VM hours and Speech minutes; compare budget | Proposed |
| R01 | Authorized human validation | Independent expert ratings, speaker-disjoint evaluation and consent | Future |

Measure evidence retrieval precision@k and recall@k using hand-identified relevant items; factual grounding as proportion of verifiable claims supported by referenced evidence; agent schema-validity and tool-success/fallback rates; p50/p95 latency, tokens, queue delays and costs. For adaptive usefulness, compare memory-driven and stateless plans on matched examples blinded to reviewer; for learning outcomes use controlled longitudinal comparison (see research roadmap). Publish measured results with denominators and failure cases; don't label a proposed target achieved.


## 9. Revised evaluation matrix: three roles and PS08

These are proposed tests, not completed results. Keep synthetic benchmark tables/CSVs above unchanged and report the actually tested version of new functionality. Use synthetic histories and clearly labeled seeded records; live human data not required for core controlled memory tests.

| ID | Scenario | Expected outcome | Status |
|---|---|---|---|
| R01 | Build profile with 5+ historical assessments; close/restart backend | Current session and older relevant records persisted, retrievable | Proposed |
| R02 | FL receives session with 3 valid attempts and compact earlier report | All 3 normalized attempts included/coverage verified, used revision and actual source refs, no fabricated score | Proposed |
| R03 | AMA sees repeated word pattern + contradictory older record | Retrieves relevant support/refute; proposes candidate or defers based on evidence, no guessed phoneme | Proposed |
| R04 | User reply "Explain in Hindi from now on" | UMA extracts one durable preference from message; validated active fact and revision | Proposed |
| R05 | "Focus on fluency for seven days" using fixed test clock | UMA stores goal with correct expiry; expires on time and drops from report, unrelated goal unaffected | Proposed |
| R06 | "Actually explain in English instead" | UMA retrieves Hindi, supersedes active preference, English in next report only | Proposed |
| R07 | "I don't agree that I struggle with that sound" | UMA reads AMA hypothesis, records dispute or asks clarification; original Azure score unchanged | Proposed |
| R08 | "Thanks" or irrelevant conversational text | UMA no-op, no durable fact | Proposed |
| R09 | Sharing both directions | UMA sees relevant AMA observation when processing reply; AMA sees new user fact when next prioritizing evidence; FL consumes both in same committed report | Proposed |
| R10 | Different real model adapter/ID | Same authorized memory preserved and relevant evidence used; model-specific wording may differ | Proposed |
| R11 | Direct edit/delete, pending stale AMA/UMA jobs | User-visible change and correct revision, subsequent tools/FL exclude deleted facts; replay cannot resurrect | Proposed |
| R12 | Cross-user access / malicious user text / wrong-role write | Deny, no cross-profile data, FL has no write interface; UMA cannot update score, AMA cannot overwrite explicit preference | Proposed |
| R13 | No-memory vs memory-backed FL, same normalized session and same model/options | Feedback reflects only relevant historical/explicit user facts, scores stay exact, compare reviewer preference with defined rubric | Proposed |
| R14 | Simultaneous AMA/UMA update from same revision | One atomic commit; stale other must reload and re-evaluate or fail visibly; no lost update | Proposed |
| R15 | Hosted rate limit, model timeout, malformed output, long session | Immediate scores stay valid; explicit pending/fallback, no silent truncation or invalid write; count attempted calls | Proposed |
| R16 | User feedback disagreement, ambiguity, forget requests | Exact authorized target or clarification; no guessed destructive edit; confirmed deletion verified | Proposed |
| R17 | Multiple feedback requests before/after agent completion | In-flight FL uses recorded valid snapshot; later FL sees latest committed revision; deleted/revoked source invalidates stale response | Proposed |

### Controlled benchmark design (small and doable)

Prepare a synthetic profile with 5–10 known historical assessment events and 4–8 user-memory cases; explicitly label old relevant, recent relevant, refuting and distractor evidence. Add a second distinct learner with similar words and different preferences. For each case record expected select/update/delete/no-op/clarification and scope. Seed fixtures explicitly (not presented as live users), run actual AMA/UMA tool requests and FL on same authorized snapshot, and record before/after revisions, actual model IDs, retrieval IDs, validated decisions and outcome. Include cases where no update is correct. Use zero tolerance for unauthorized reads/writes and deleted data resurrection. No fabricated evaluation values.

| Metric | How to measure |
|---|---|
| Retrieval precision@k | Relevant retrieved items / retrieved items, with hand-labeled truth |
| Recall@k | Relevant retrieved items / total labeled relevant items in scoped case |
| Extraction accuracy | Correct typed fact/key/value/scope/expiry vs expected case; report denominator and precision/recall if multi-fact |
| Contradiction/update accuracy | Expected active fact/state after each revision compared to actual; count no-op and clarification separately |
| Deletion correctness | Correct removal from active store/retrieval/report/future FL and stale job rejected, confirm actual purge scope; not just a UI hide |
| Inter-agent sharing | Recorded scoped read of other role's committed fact/evidence and changed subsequent action/feedback; exact pass count |
| Factual grounding | Verifiable claims with valid supporting evidence or explicit uncertainty / verifiable claims; no unaudited claims |
| Personalized usefulness | Same model/current evidence, history vs no history; blinded rubric (relevance, correct goal, clarity, no false inference), label small test |
| Context efficiency | Actual input tokens: full current normalized session + compact past vs same current + full past, plus retrieval coverage; don't claim token reduction by dropping evidence |
| Latency/cost | FL p50/p95, AMA/UMA whole-job and queue delay separately, model calls and retries/session, actual provider cost |

A demo comparison with memory is not causal evidence of learning gain. Research study requires independent human measurements. For this hackathon prioritize actual PS08 retrieval precision/recall, long-term factual consistency, personalization, compact context and update/deletion correctness.

### Example trace for a meaningful demo

- Seed earlier synthetic session records, authorize current student.
- FL receives all normalized current attempts and prior committed report R1, gives personalized feedback.
- AMA reads relevant old evidence and commits candidate pattern R2.
- User replies "explain in Hindi and focus on fluency for seven days"; UMA reads R2, commits R3 with two active user facts and source message ID.
- AMA next session can retrieve R3's goal; FL actual alternate model reads R3 and uses Hindi/fluency without inventing scores.
- User replaces or deletes preference, commit R4; rerun feedback and preserve history only within deletion rules. Record actual event/role/ID and compare no-memory baseline.

