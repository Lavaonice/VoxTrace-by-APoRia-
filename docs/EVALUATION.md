# Evaluation

Evaluation plan, verified live Azure Speech benchmark results (synthetic audio), and remaining validation checklist for **APoRia VoxTrace**.

> **Important:** All benchmark results below were produced using **Azure Neural TTS / SSML-perturbed synthetic audio** against Azure Speech (`centralindia`, `HundredMark`, `Phoneme` granularity, `enable_miscue=True`, default/SAPI alphabet unless noted). They validate API integration, response schema differences, and controlled edge-case behavior — **not** real human microphone performance or learning efficacy.

## 1. Test Scripts & Saved Artifacts

Compact benchmark summaries are committed under `docs/benchmarks/`. Per-locale raw JSON outputs are gitignored and regenerated locally when running the scripts in `tests/`.

- [tests/pronunciation_helper.py](../tests/pronunciation_helper.py) — shared runner (`--mode mic`, `--mode synth`, `--mode file`)
- [tests/test_pronunciation_en.py](../tests/test_pronunciation_en.py) & [tests/test_pronunciation_ko.py](../tests/test_pronunciation_ko.py) — single-language tests
  - Local raw outputs (gitignored): `tests/sample_output_en.json`, `tests/sample_output_ko.json`
- [tests/test_pronunciation_multilang.py](../tests/test_pronunciation_multilang.py) — 10-language capability check
  - Summary: [benchmarks/multilang_summary.json](benchmarks/multilang_summary.json) (raw JSONs gitignored in `tests/multilang_outputs/`)
- [tests/test_pronunciation_scenarios.py](../tests/test_pronunciation_scenarios.py) — English scenario deep-dive (incl. SSML `<phoneme>` mispronunciation and multi-word insertion check)
  - Summary: [benchmarks/en_scenarios_summary.json](benchmarks/en_scenarios_summary.json) (raw JSONs gitignored in `tests/scenario_outputs/`)
- [tests/test_scenarios_12lang.py](../tests/test_scenarios_12lang.py) — 12-language automated scenario matrix
  - Summary: [benchmarks/scenarios_12lang_summary.json](benchmarks/scenarios_12lang_summary.json) (raw JSONs gitignored in `tests/scenario_outputs_12lang/`)

### Running Tests

```bash
python -X utf8 tests/test_pronunciation_en.py --mode synth
python -X utf8 tests/test_pronunciation_ko.py --mode synth
python -X utf8 tests/test_pronunciation_multilang.py
python -X utf8 tests/test_scenarios_12lang.py
```

---

## 2. Sub-Word Capability Matrix (12 Locales, Default Alphabet)

Every locale returned `RecognitionStatus: "Success"` with utterance- and word-level scores (`AccuracyScore`, `FluencyScore`, `CompletenessScore`, `PronScore`, `Offset`, `Duration`). However, **sub-word label availability varies sharply by language:**

| Language | Locale | Voice | Acc | Flu | Cmp | Pron | Conf. | SNR (dB) | Words | `Syllables` key | `Grapheme` labeled | `Syllable` labeled | `Phoneme` labeled |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :---: | :---: | :---: | :---: |
| English | `en-US` | `AvaNeural` | 95.0 | 99.0 | 100.0 | 96.8 | 0.994 | 34.8 | 5 | Yes | **16/16** | **16/16** | **40/40** |
| Korean | `ko-KR` | `SunHiNeural` | 84.0 | 99.0 | 100.0 | 90.2 | 0.980 | 44.7 | 3 | Yes | 0/5 | 0/5 | 0/28 |
| Chinese (Simplified) | `zh-CN` | `XiaoxiaoNeural` | 95.0 | 99.0 | 100.0 | 96.8 | 0.972 | 45.4 | 5 | Yes | **7/7** | 0/7 | **8/8** |
| Japanese | `ja-JP` | `NanamiNeural` | 88.0 | 99.0 | 100.0 | 92.6 | 0.924 | 46.8 | 6 | Yes | 0/11 | 0/11 | 0/21 |
| French | `fr-FR` | `DeniseNeural` | 93.0 | 98.0 | 100.0 | 95.4 | 0.924 | 42.2 | 6 | Yes | **7/9** | 0/9 | 0/27 |
| German | `de-DE` | `KatjaNeural` | 94.0 | 99.0 | 100.0 | 96.2 | 0.975 | 41.0 | 5 | Yes | **10/10** | 0/10 | 0/26 |
| Spanish | `es-ES` | `ElviraNeural` | 96.0 | 98.0 | 100.0 | 97.2 | 0.968 | 37.7 | 5 | Yes | **11/11** | 0/11 | 0/23 |
| Russian | `ru-RU` | `SvetlanaNeural` | 100.0 | 99.0 | 100.0 | 99.4 | 0.988 | 39.0 | 4 | **No** | — | — | 0/29 |
| Persian* | `fa-IR` | `DilaraNeural` | 74.0 | 98.0 | 83.0 | 80.6 | 0.929 | 35.4 | 6 | **No** | — | — | 0/23 |
| Arabic (Saudi) | `ar-SA` | `ZariyahNeural` | 100.0 | 97.0 | 100.0 | 98.2 | 0.964 | 41.9 | 3 | Yes | 0/3 | 0/3 | 0/17 |
| Pashto* | `ps-AF` | `LatifaNeural` | 100.0 | 100.0 | 100.0 | 100.0 | **0.592** | 38.5 | 7 | **No** | — | — | 0/31 |
| Hindi | `hi-IN` | `SwaraNeural` | 97.0 | 95.0 | 100.0 | 96.4 | 0.961 | 43.8 | 5 | Yes | 0/9 | 0/9 | 0/24 |

*\*`fa-IR` and `ps-AF` returned live responses in this test; treat them as experimental and verify support against current Azure documentation before relying on them in production.*

> Note: `"0/28"` means Azure still returned 28 timed/scored phoneme entries with `"Phoneme": ""` empty labels.

### Reference Sentences Used

| Locale | Sentence | Duration (ms) | Notable Observation |
| --- | --- | ---: | --- |
| `en-US` | `Artificial intelligence is transforming education.` | 3,410 | Full named syllables & phonemes |
| `ko-KR` | `안녕하세요, 만나서 반갑습니다.` | 2,670 | 28 unnamed phoneme slots; `Syllables` empty on 2 of 3 words |
| `zh-CN` | `你好，很高兴认识你。` | 1,950 | Tone-numbered pinyin labels (`ni 3`, `hao 3`, ...) + character graphemes |
| `ja-JP` | `こんにちは、はじめまして。` | 2,040 | Split into `こんに` / `ち` / `は` / `はじめ` / `まし` / `て`; comma normalized to `。` |
| `fr-FR` | `Bonjour, ravi de faire votre connaissance.` | 2,700 | Orthographic graphemes (`bon`, `jour`, `ra`, `vi`, ...); no phoneme names |
| `de-DE` | `Hallo, freut mich, Sie kennenzulernen.` | 2,830 | Orthographic graphemes (`hal`, `lo`, `freut`, ...); no phoneme names |
| `es-ES` | `Hola, mucho gusto en conocerte.` | 2,030 | Orthographic graphemes (`ho`, `la`, `mu`, `cho`, ...); no phoneme names |
| `ru-RU` | `Привет, очень приятно познакомиться.` | 2,290 | No `Syllables` key |
| `fa-IR` | `سلام، از آشنایی با شما خوشوقتم.` | 1,730 | Opening `سلام،` flagged `Omission` even on baseline (missing score/offset/duration) |
| `ar-SA` | `مرحباً، تشرفت بمعرفتك.` | 2,670 | Unnamed sub-word slots |
| `ps-AF` | `سلام، ستاسو سره په لیدو خوښ شوم.` | 1,870 | `Confidence` pinned at `0.592`; punctuation attached to words |
| `hi-IN` | `नमस्ते, आपसे मिलकर खुशी हुई।` | 2,720 | Punctuation attached to last word (`हुई।`); unnamed sub-word slots |

### Follow-Up: `phonemeAlphabet: "IPA"`

Re-running all 11 non-English locales with `phonemeAlphabet: "IPA"` did **not** populate any missing phoneme or syllable labels, and **regressed `zh-CN` from `8/8` labeled phonemes down to `0/0`**. Keep the default alphabet (omit `phonemeAlphabet`).

---

## 3. 12-Language Scenario Matrix

Each locale was tested with: (1) baseline control, (2) wrong-word substitution (`mispron`), (3) skipped word (`omit`), (4) extra word inserted (`insert`), (5) SSML `rate="-40%"` + `1200ms` breaks between chunks (`slow`), and (6) 5 repeated assessments of the identical baseline WAV (`consistency_5x`).

| Language | Mispronunciation | Omission | Insertion Flag | Slow / Pauses (Fluency Δ) | 5× Consistency (`stdev`) |
| --- | :---: | :---: | :---: | :---: | :---: |
| `en-US` | PASS (2 `Mispron`) | PASS (`transforming`) | NO (Pron `96.8→89.8`) | PASS (`99→58`, −41) | PASS (`0.0`) |
| `ko-KR` | PASS (2 `Mispron`) | PASS (`만나서`) | NO (Pron `90.2→82.0`) | PASS (`99→71`, −28) | PASS (`0.0`) |
| `zh-CN` | PASS (`Mispron`+`Omit`) | PASS (`高兴`) | NO (Pron `96.8→88.4`) | PASS (`99→53`, −46) | PASS (`0.0`) |
| `ja-JP` | PASS (`Mispron`+`Omit`+`Ins`) | PASS (`はじめ`) | PARTIAL (flagged `こんにちは`) | PASS (`99→65`, −34) | PASS (`0.0`) |
| `fr-FR` | PARTIAL (`Omit`+`Ins`, no `Mispron`) | PASS (`faire`) | NO (`ravi` flagged `Mispron`) | PASS (`98→47`, −51) | PASS (`0.0`) |
| `de-DE` | PASS (3 `Mispron`) | PASS (`freut`) | NO (`freut` flagged `Mispron`) | PASS (`99→56`, −43) | PASS (`0.0`) |
| `es-ES` | PASS (2 `Mispron`) | PASS (`gusto`) | NO (Pron `97.2→86.2`) | PASS (`98→48`, −50) | PASS (`0.0`) |
| `ru-RU` | PASS (3 `Mispron`) | PASS (`приятно`) | NO (Pron `99.4→93.0`) | PASS (`99→54`, −45) | PASS (`0.0`) |
| `fa-IR`* | PASS (2 `Mispron`) | PASS (`آشنایی`) | PARTIAL (flagged `از`) | PASS (`98→40`, −58) | PASS (`0.0`) |
| `ar-SA` | WEAK (Acc `100→90`, no flag) | PASS (`تشرفت`) | PARTIAL (flagged `مرحباً`) | PASS (`97→69`, −28) | PASS (`0.0`) |
| `ps-AF`* | PARTIAL (`Omit`+`Ins`, no `Mispron`) | PASS (`لیدو`) | NO (Pron `100→99.4`) | PASS (`100→42`, −58) | PASS (`0.0`) |
| `hi-IN` | PASS (2 `Mispron`) | PASS (`मिलकर`) | NO (Pron `96.4→91.0`) | PASS (`95→46`, −49) | PASS (`0.0`) |
| **Totals** | **11/12 flagged** (1 weak) | **12/12 PASS** | **3/12 emitted flag** (0 exact) | **12/12 PASS** | **12/12 PASS** |

### Full Score Matrix (`Accuracy / Fluency / Completeness / PronScore`)

| Locale | Baseline | Mispronunciation | Omission | Insertion | Slow + Pauses |
| --- | :---: | :---: | :---: | :---: | :---: |
| `en-US` | `95 / 99 / 100 / 96.8` | `53 / 99 / 60 / 63.6` | `75 / 99 / 80 / 80.8` | `86 / 91 / 100 / 89.8` | `76 / 58 / 100 / 70.0` |
| `ko-KR` | `84 / 99 / 100 / 90.2` | `42 / 96 / 33 / 47.4` | `50 / 99 / 67 / 63.2` | `74 / 88 / 100 / 82.0` | `77 / 71 / 100 / 78.0` |
| `zh-CN` | `95 / 99 / 100 / 96.8` | `57 / 82 / 60 / 62.6` | `74 / 99 / 80 / 80.2` | `93 / 83 / 100 / 88.4` | `86 / 53 / 100 / 69.0` |
| `ja-JP` | `86 / 99 / 100 / 91.4` | `66 / 74 / 67 / 67.8` | `75 / 99 / 83 / 81.4` | `77 / 45 / 83 / 59.0` | `83 / 65 / 100 / 75.6` |
| `fr-FR` | `94 / 98 / 100 / 96.0` | `59 / 73 / 67 / 63.4` | `75 / 98 / 83 / 81.2` | `88 / 92 / 83 / 85.8` | `83 / 47 / 100 / 64.8` |
| `de-DE` | `94 / 99 / 100 / 96.2` | `44 / 54 / 40 / 43.6` | `75 / 98 / 80 / 80.6` | `86 / 75 / 80 / 78.2` | `90 / 56 / 100 / 71.6` |
| `es-ES` | `96 / 98 / 100 / 97.2` | `68 / 85 / 60 / 66.6` | `76 / 98 / 80 / 81.2` | `91 / 80 / 100 / 86.2` | `96 / 48 / 100 / 68.0` |
| `ru-RU` | `100 / 99 / 100 / 99.4` | `57 / 27 / 25 / 31.8` | `75 / 97 / 75 / 79.4` | `95 / 90 / 100 / 93.0` | `100 / 54 / 100 / 72.4` |
| `fa-IR` | `73 / 98 / 83 / 80.0` | `49 / 48 / 50 / 48.6` | `55 / 84 / 50 / 57.8` | `77 / 94 / 83 / 81.6` | `90 / 40 / 83 / 58.6` |
| `ar-SA` | `100 / 97 / 100 / 98.2` | `90 / 96 / 100 / 93.2` | `67 / 99 / 67 / 73.4` | `100 / 80 / 100 / 88.0` | `100 / 69 / 100 / 81.4` |
| `ps-AF` | `100 / 100 / 100 / 100.0` | `71 / 82 / 71 / 73.2` | `85 / 100 / 86 / 88.2` | `100 / 99 / 100 / 99.4` | `100 / 42 / 100 / 65.2` |
| `hi-IN` | `97 / 95 / 100 / 96.4` | `64 / 65 / 60 / 61.8` | `79 / 93 / 80 / 82.0` | `94 / 87 / 100 / 91.0` | `98 / 46 / 100 / 67.2` |

### Additional English Deep-Dive (`tests/test_pronunciation_scenarios.py`)

- **SSML `<phoneme>` distortion** (`education`): dropped `88.0` → **`6.0`** (`ErrorType: "Mispronunciation"`).
- **1.2–1.5s pauses + `-40%` rate**: dropped `FluencyScore` `99.0` → `56.0`, and also caused a false-positive `Mispronunciation` on `education` (`53.0`) and `CompletenessScore` `80.0`.
- **1 extra word (`really`) and 3 extra words (`completely and rapidly`)**: neither emitted `ErrorType: "Insertion"`; extra speech was absorbed into neighboring word scores/timing gaps (`is`: `97.0 → 60.0` / `59.0`).

---

## 4. Key Takeaways for Design

1. **Expect 3 granularity tiers:** Full named phonemes/syllables (`en-US`), partial graphemes/pinyin (`zh-CN`, `fr-FR`, `de-DE`, `es-ES`), and word-only labels (`ko-KR`, `ja-JP`, `ru-RU`, `fa-IR`, `ar-SA`, `ps-AF`, `hi-IN`). Never fabricate labels for empty `""` slots.
2. **Guard omitted-word fields:** `Omission` entries omit `AccuracyScore`, `Offset`, and `Duration` (and return `Phonemes: []`). Store missing values as `null`, not `0`.
3. **Do not rely solely on Azure `Insertion` flags:** only 3/12 locales emitted them, and none isolated the inserted word cleanly. Add a transcript-alignment pass if explicit insertion tracking is needed.
4. **Avoid global confidence thresholds:** Pashto (`ps-AF`) returned `Confidence = 0.592` across all 5 scenarios even with `PronScore = 100.0`.
5. **Normalize punctuation & tokenization separately:** preserve raw `Word` tokens (e.g., `سلام،`, `شوم.`, `हुई।`, Japanese `こんに / ち / は`) alongside normalized comparison forms.
6. **Keep default alphabet** rather than switching to `IPA` (preserves `zh-CN` tone-numbered pinyin labels).

---

## 5. Pending Tests (Not Yet Run / Implemented)

| Test | Status | Notes |
| --- | :---: | --- |
| Real microphone recording | Pending | Run `tests/test_pronunciation_en.py` / `tests/test_pronunciation_ko.py` with human speakers |
| Switch between AI models (memory portability) | Not implemented | Requires learner memory store + multi-model adapter in `backend/` |
| Delete an incorrect memory | Not implemented | Requires learner memory store + deletion endpoint/tests in `backend/` |
| Cross-user isolation & stale-job fencing | Not implemented | Planned once DB/auth/agents exist |
| OpenRouter latency, quota, and agent evaluation | Not implemented | Planned once agent roles are built |

---

## 6. Results Log

| Date | Summary | Notes |
| --- | --- | --- |
| 2026-12-26 | Initial `en-US` & `ko-KR` live Azure Speech tests | Verified key/region (`centralindia`); discovered empty `ko-KR` phoneme/syllable labels |
| 2026-12-26 | 10-language capability check + `IPA` follow-up | All 12 locales returned `Success`; `IPA` regressed `zh-CN` (`8/8 → 0/0`) |
| 2026-12-26 | 12-language scenario suite + English deep-dive | Omission 12/12, Fluency 12/12, 5× Consistency 12/12 (`stdev = 0.0`), Insertion flag 3/12 (0 exact) |
