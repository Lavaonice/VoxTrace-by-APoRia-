# Speech Assessment & Multilingual Evidence — v0.6

[Documentation index](README.md) · [Evaluation](EVALUATION.md) · [API](API_AND_DATA_CONTRACTS.md) · [Sources](SOURCES.md)

> **v0.6 update (30 December 2026):** Replaced single-shot `recognize_once_async()` with **continuous file assessment** (`azure-continuous/1`, `backend/speech/aggregation.py`, `backend/speech/alignment.py`) to eliminate the ~30-second truncation cutoff, and expanded English support to **three distinct locales** (`en-US`, `en-GB`, `en-IN` → **14 locales total**).

## 1. Current Integration (`backend/speech/azure_adapter.py`)

- Resource: Azure AI Speech Standard S0 (`AZURE_SPEECH_REGION`, default `centralindia`).
- Input validation: requires valid RIFF/WAVE header (`>= 44` bytes, `RIFF` + `WAVE`) plus `wave.open()` check verifying non-zero duration and complete PCM payload bytes; size cap `MAX_AUDIO_BYTES = 10 MB` (`backend/config.py:150` ≈ ~312 seconds at 16 kHz mono 16-bit PCM).
- Frontend encoding (`frontend/src/utils/audioToWav.ts`): decodes any browser `MediaRecorder` blob via `AudioContext.decodeAudioData()`, resamples with `OfflineAudioContext` to **16 kHz mono**, encodes **16-bit PCM WAV**.
- Azure SDK config (continuous mode):
  - `grading_system = HundredMark`
  - `granularity = Phoneme`
  - `enable_miscue = False` (Azure does not support `EnableMiscue` in continuous mode; transcript differences are computed locally via `backend/speech/alignment.py`)
  - Default alphabet (`SAPI`) — kept intentionally so `zh-CN` preserves tone-numbered pinyin labels.
- Execution: FastAPI runs `assess_wav_bytes` inside `starlette.concurrency.run_in_threadpool(...)` (`backend/api/routes.py`) and re-checks idempotency after recognition completes. Bounded callback wait: `max(60.0, min(duration + 60.0, 900.0))` seconds.
- Temporary WAV handling: writes to `tempfile.TemporaryDirectory()`, stops continuous recognition and releases `recognizer` and `audio_config` in `finally:` to prevent Windows file-lock issues.

## 2. Continuous File Assessment (`azure-continuous/1`)

Production WAV uploads run one scripted continuous recognition session with the full immutable reference text and target locale, collecting deduplicated `RecognizedSpeech` segments until `session_stopped` or `CancellationReason.EndOfStream`.

- **Raw envelope preserved unchanged:** `assessments.raw_snapshot_json` stores `schema_version: "azure-continuous/1"`, `completed`, `audio_duration_ms`, `no_match_count`, and the original `segments` array.
- **No partial scoring:** canceled, timed-out, malformed, or `no_match` outcomes do **not** emit scores or pronunciation evidence.
- **Whole-recording metrics (`backend/speech/aggregation.py`, `metric_sources: "voxtrace_derived"`):**
  - **Accuracy:** mean valid Azure word accuracy across timed provider words that align to **both** the lexical transcript and the reference (excludes ambiguous/extra words; exposes `accuracy_coverage`).
  - **Completeness:** exact reference unit coverage (`reference_count`, `recognized_count`, `matched_count`, `unit`) — **not** verified spoken completeness.
  - **Fluency:** union of timed recognized word intervals divided by first-to-last word span (includes inter-segment pauses; `null` if timing or coverage is incomplete). Timing-based continuity proxy, **not** native Azure fluency.
  - **Prosody:** duration-weighted segment `ProsodyScore` only if available for `en-US`.
  - **Pronunciation:** Microsoft's documented sorted-component weighted formula applied to derived components (`[0.4, 0.2, 0.2, 0.2]` with prosody, `[0.6, 0.2, 0.2]` without); `null` if required components are missing.
- **Separate score cohorts:** `MemoryService.build_compact_report()` exposes `historical_average_method` and `historical_averages_by_method` (`azure_speech` vs. `voxtrace_derived`). `progressService.ts` trends only the newest scoring method while keeping earlier sessions in history.
- **Conservative alignment (`backend/speech/alignment.py`):** NFC + casefold + comparison-only punctuation stripping with `difflib.SequenceMatcher(..., autojunk=False)` so repeated words stay legitimate. `zh-CN`/`ja-JP` use `unit: "character"`; all other locales use orthographic words.
- **Memory eligibility:** potential omissions, insertions, and substitutions remain in `transcript_alignment_candidates` with `memory_eligible: false`. Only provider-observed words aligned to both transcript and reference (`memory_eligible: true`) are persisted in `evidence_units` for AMA and local weak-word tracking. Old `Omission`/`Insertion` rows are excluded from `retrieval.py` and `ama.py`.
- **Historical note:** prior single-shot `recognize_once_async()` runs in local DB truncated recordings over ~30 s (`30.37 s`, `31.10 s`, `30.43 s`); existing DB rows are kept immutable and tagged `azure_speech`.

## 3. Normalizer Implementation (`backend/speech/normalizer.py`)

- **Tick conversion:** `TICKS_PER_MS = 10_000.0` (100 ns Azure ticks → ms).
- **Null vs. zero:** `_num_or_none()` preserves real `0` / `0.0` and maps missing, boolean, non-finite (`NaN`/`Inf`), or non-numeric values to `None`.
- **Subword provenance:** empty phoneme labels stay `label: None`, `label_source: "unlabeled_slot"`; absent `Syllables` key stays `syllables: None`.
- **Experimental locale warnings:** appended for `ps-AF` and `fa-IR`.
- **Continuous mode fields added to `assessment/1`:** `source.config.recognition_mode`, `source.config.miscue_source`, `metric_sources`, `metric_methods`, `audio_duration_ms`, `segment_count`, `alignment_summary`, `lexical_text`, `accuracy_coverage`, `words[].evidence_kind`, `words[].memory_eligible`.

## 4. 14-Locale Capability Matrix (`backend/speech/locales.py`)

Matches `LOCALE_CAPABILITIES` and live `centralindia` Azure checks (synthetic Neural TTS, default SAPI alphabet). **`en-US` and `zh-CN` are the only locales with `named_phonemes=True`.**

| Locale | Name | Experimental | `named_phonemes` | `named_syllables` | `grapheme_labels` | `syllables_key_expected` | `default_voice` | Observed SAPI notes |
| --- | --- | :---: | :---: | :---: | :---: | :---: | --- | --- |
| `en-US` | English (US) | No | Yes | Yes | Yes | Yes | `en-US-AvaNeural` | Full named phonemes (40/40) and syllables (16/16) |
| `en-GB` | English (UK) | No | No | No | Yes | Yes | `en-GB-SoniaNeural` | Live check (30 Dec): partial grapheme fragments (2/6); 0 named phonemes/syllables |
| `en-IN` | English (India) | No | No | No | Yes | Yes | `en-IN-NeerjaNeural` | Live check (30 Dec): partial grapheme fragments (2/7); 0 named phonemes/syllables |
| `ko-KR` | Korean | No | No | No | No | Yes | `ko-KR-SunHiNeural` | 0/28 named phonemes; unnamed timed slots |
| `zh-CN` | Chinese (Simplified) | No | Yes | No | Yes | Yes | `zh-CN-XiaoxiaoNeural` | 8/8 tone-numbered pinyin labels (keep default SAPI alphabet) |
| `ja-JP` | Japanese | No | No | No | No | Yes | `ja-JP-NanamiNeural` | 0/21 named phonemes; character-level alignment fallback |
| `fr-FR` | French | No | No | No | Yes | Yes | `fr-FR-DeniseNeural` | 7/9 written grapheme fragments; 0/27 named phonemes |
| `de-DE` | German | No | No | No | Yes | Yes | `de-DE-KatjaNeural` | 10/10 written grapheme fragments; 0/26 named phonemes |
| `es-ES` | Spanish (Spain) | No | No | No | Yes | Yes | `es-ES-ElviraNeural` | 11/11 written grapheme fragments; 0/23 named phonemes |
| `ru-RU` | Russian | No | No | No | No | No | `ru-RU-SvetlanaNeural` | No `Syllables` key; 0/29 named phonemes |
| `fa-IR` | Persian | **Yes** | No | No | No | No | `fa-IR-DilaraNeural` | No `Syllables` key; baseline clipped opening word |
| `ar-SA` | Arabic (Saudi Arabia) | No | No | No | No | Yes | `ar-SA-ZariyahNeural` | Weak mispronunciation flagging; 0/17 named phonemes |
| `ps-AF` | Pashto | **Yes** | No | No | No | No | `ps-AF-LatifaNeural` | ASR confidence pinned at `0.592`; do not gate on confidence |
| `hi-IN` | Hindi | No | No | No | No | Yes | `hi-IN-SwaraNeural` | Punctuation may attach to trailing words; 0/24 named phonemes |

All 14 locales have `insertion_flag_reliable = False` and curated starter passages in `PASSAGES` (including `en-gb-demo-1` and `en-in-demo-1`).

## 5. UI & Validation Notes

- `SpeechAssessmentResultsPage.tsx` displays `REVIEW TRANSCRIPT` for `memory_eligible === false`, labels continuous completeness as **`REFERENCE COVERAGE`**, discloses estimated whole-recording metrics, and lists `Possible transcript differences`.
- `ProgressPage.tsx` shows a scoring-method note when viewing `voxtrace_derived` or mixed cohorts (`scoreMethod` / `hasMixedScoreMethods`).
- `tests/test_continuous_assessment.py` (11/11 passing) covers mocked continuous behavior. **Still recommended before production rollout:** run live Azure tests on real short/long (>30 s) WAVs with intentional pauses and miscues across locales.
- References: [Microsoft Pronunciation Assessment Guide](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment) · [Azure Python Continuous Assessment Sample](https://github.com/Azure-Samples/cognitive-services-speech-sdk/blob/master/scenarios/python/console/language-learning/pronunciation_assessment.py).
