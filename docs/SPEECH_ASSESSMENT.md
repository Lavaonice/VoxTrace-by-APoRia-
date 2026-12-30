# Speech Assessment & Multilingual Evidence — v0.5

[Documentation index](README.md) · [Evaluation](EVALUATION.md) · [API](API_AND_DATA_CONTRACTS.md) · [Sources](SOURCES.md)

> **v0.5 code-verified reference (`main` @ `397ceef`):** Documents `backend/speech/azure_adapter.py`, `backend/speech/normalizer.py`, `backend/speech/locales.py`, `frontend/src/utils/audioToWav.ts`, and `frontend/src/pages/SpeechAssessmentResultsPage.tsx`.

## 1. Current Integration (`backend/speech/azure_adapter.py`)

- Resource: Azure AI Speech Standard S0 (`AZURE_SPEECH_REGION`, default `centralindia`).
- Input validation (`azure_adapter.py:35`): requires valid RIFF/WAVE header (`>= 44` bytes, `RIFF` + `WAVE`); size cap `MAX_AUDIO_BYTES = 10 MB` (`backend/config.py:150` ≈ ~312 seconds at 16 kHz mono 16-bit PCM).
- Frontend encoding (`frontend/src/utils/audioToWav.ts`): decodes any browser `MediaRecorder` blob via `AudioContext.decodeAudioData()`, resamples with `OfflineAudioContext` to **16 kHz mono**, encodes **16-bit PCM WAV** with no client-side duration cap.
- Azure SDK config (`azure_adapter.py:54-65`):
  - `grading_system = HundredMark`
  - `granularity = Phoneme`
  - `enable_miscue = True`
  - Default alphabet (`SAPI`) — **kept intentionally**, because switching `phonemeAlphabet=IPA` dropped `zh-CN` named phonemes from `8/8` to `0/0` in synthetic testing (see [EVALUATION.md](EVALUATION.md)).
- Temporary WAV handling: writes to `tempfile.TemporaryDirectory()`, releases `recognizer` and `audio_config` in `finally:` to avoid Windows file-lock errors, then deletes the temp file on exit.

### Known Active Bug: `recognize_once_async()` Truncates Recordings > ~30 s

In [azure_adapter.py:76](../backend/speech/azure_adapter.py#L76):
```python
result = recognizer.recognize_once_async().get()
```
`recognize_once_async()` is Azure's **single-shot utterance recognizer**: it stops after the first end-of-utterance pause or around **~30 seconds**, rather than reading the entire WAV file.

**Verified evidence from `backend/voxtrace.db`:**

| Timestamp | Locale | Ref words | Recognized | Azure duration | Completeness | Missing tail |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| `2026-12-28 15:36` | `en-US` | 39 | 35 | **30.37 s** | **62.0** | 7 words (`"...treatise regarding obscure 18th-century botanical illustrations."`) |
| `2026-12-28 13:05` | `hi-IN` | 65 | 54 | **31.10 s** | **77.0** | 13 words (cut off mid-sentence at `"तकनीकी के दास बन?"`) |
| `2026-12-28 11:14` | `en-US` | 59 | 53 | **30.43 s** | **86.0** | 6 words (`"...the cognitive bias or superficial analysis."`) |

**Planned fix (not yet applied):** migrate `AzureSpeechAdapter` to `start_continuous_recognition_async()` (collecting all `recognized` segments until `session_stopped`/`canceled`) or segment longer passages, and validate `enable_miscue` behavior across segments.

## 2. Normalizer Implementation (`backend/speech/normalizer.py`)

`normalize_azure_result()` maps raw Azure JSON into `assessment/1`:

- **Tick conversion:** `TICKS_PER_MS = 10_000.0` (100 ns Azure ticks → ms, rounded to 1 decimal).
- **Null vs. zero:** `_num_or_none()` preserves real `0` / `0.0` while converting missing/boolean/non-numeric values to `None`.
- **Token normalization:** `normalize_token()` applies Unicode `NFC`, strips punctuation via `_PUNCT_RE`, and `.casefold()`s into a separate `normalized` field (preserving original `surface`).
- **Subword provenance (`label_source`):**
  - `Phonemes[]`: non-empty `Phoneme` → `provider_named`; empty → `label: None`, `label_source: "unlabeled_slot"` (counted in `unnamed_phoneme_slots`).
  - `Syllables[]`: absent key → `syllables: None` (`syllables_key_present: False`); non-empty `Syllable` → `provider_named`; else non-empty `Grapheme` → `written_fragment`; else → `unlabeled_slot`.
- **Failure statuses:** non-`Success` `RecognitionStatus`, missing `NBest`, canceled, or `NoMatch` return structured `assessment/1` with `metrics.* = None` and explicit `warnings` (no fabricated scores).
- **Experimental locale warnings:** automatically appended for `ps-AF` (pinned ASR confidence quirk) and `fa-IR` (opening-token clipping observed in baseline TTS test).
- **Transcript alignment candidates:** `align_transcript_candidates()` runs `difflib.SequenceMatcher` over whitespace-split normalized reference vs. recognized tokens and emits `insert`/`delete`/`replace` spans separately from Azure `ErrorType` flags (does **not** overwrite Azure flags).
- **Note on non-space-delimited scripts:** whitespace splitting in `align_transcript_candidates()` and `PracticeSetupPage.tsx` `countWords()` is coarse for `zh-CN`/`ja-JP`.

## 3. 12-Locale Capability Matrix (`backend/speech/locales.py`)

Matches `LOCALE_CAPABILITIES` and observed synthetic Azure SAPI benchmark outputs (`docs/benchmarks/baseline_capabilities.csv`). `en-US` and `zh-CN` are the only locales with `named_phonemes=True`.

| Locale | Name | Experimental | `named_phonemes` | `named_syllables` | `grapheme_labels` | `syllables_key_expected` | `default_voice` | Observed SAPI notes |
| --- | --- | :---: | :---: | :---: | :---: | :---: | --- | --- |
| `en-US` | English (US) | No | Yes | Yes | Yes | Yes | `en-US-AvaNeural` | 40/40 named phonemes, 16/16 syllables |
| `ko-KR` | Korean | No | No | No | No | Yes | `ko-KR-SunHiNeural` | 0/28 named phonemes; unnamed timed slots |
| `zh-CN` | Chinese (Simplified) | No | Yes | No | Yes | Yes | `zh-CN-XiaoxiaoNeural` | 8/8 tone-numbered pinyin labels (keep default SAPI alphabet) |
| `ja-JP` | Japanese | No | No | No | No | Yes | `ja-JP-NanamiNeural` | 0/21 named phonemes; segmentation splits kana tokens |
| `fr-FR` | French | No | No | No | Yes | Yes | `fr-FR-DeniseNeural` | 7/9 written grapheme fragments; 0/27 named phonemes |
| `de-DE` | German | No | No | No | Yes | Yes | `de-DE-KatjaNeural` | 10/10 written grapheme fragments; 0/26 named phonemes |
| `es-ES` | Spanish (Spain) | No | No | No | Yes | Yes | `es-ES-ElviraNeural` | 11/11 written grapheme fragments; 0/23 named phonemes |
| `ru-RU` | Russian | No | No | No | No | No | `ru-RU-SvetlanaNeural` | No `Syllables` key; 0/29 named phonemes |
| `fa-IR` | Persian | **Yes** | No | No | No | No | `fa-IR-DilaraNeural` | No `Syllables` key; baseline clipped opening word as `Omission` |
| `ar-SA` | Arabic (Saudi Arabia) | No | No | No | No | Yes | `ar-SA-ZariyahNeural` | Weak mispronunciation flagging; 0/17 named phonemes |
| `ps-AF` | Pashto | **Yes** | No | No | No | No | `ps-AF-LatifaNeural` | ASR confidence pinned at `0.592`; do not gate on confidence |
| `hi-IN` | Hindi | No | No | No | No | Yes | `hi-IN-SwaraNeural` | Punctuation may attach to trailing words; 0/24 named phonemes |

All 12 locales have `insertion_flag_reliable = False` in `locales.py` and at least one curated passage in `PASSAGES` (`en-demo-1`, `en-demo-2`, `ko-demo-1`, `ko-demo-2`, plus one `*-demo-1` each for the remaining 10 locales).

## 4. UI Handling of Missing Phoneme Labels

- In `frontend/src/pages/SpeechAssessmentResultsPage.tsx`, `classifyWord()` checks whether `word.phonemes` contains any non-empty `label`:
  - If present: renders `/${namedPhonemes.join(' ')}/`.
  - If absent: renders `Accuracy XX%` (or `Unscored`) and appends *"Provider returned timed subword slots without named phoneme labels."*
- Results page also displays a non-named-phoneme notice for Asian/non-Latin/grapheme-only locales so learners never assume missing labels indicate silent or broken speech.
- Browser live word highlighting (`frontend/src/hooks/useSpeechReadingSession.ts`) uses `SpeechRecognition` / `webkitSpeechRecognition` purely for visual cursor feedback during recording and falls back gracefully if unsupported — **never** used for scoring.

## 5. Insertion, Omission & Repeated-Word Hypotheses

- **Omission:** detected 12/12 in the synthetic scenario suite (`docs/benchmarks/scenarios_12lang_summary.json`).
- **Insertion:** only 3/12 locales emitted an insertion flag (0/12 cleanly isolated). `align_transcript_candidates()` surfaces lexical diff candidates separately with `source: "transcript_alignment"`.
- **No fabricated phonetic diagnoses:** `AMA` receives `has_named_phonemes = locale in ("en-US", "zh-CN")` and is explicitly instructed never to invent phoneme names when false. Without a licensed lexicon/G2P + human-validated acoustic alignment, repeated low scores remain **word-level candidate hypotheses** only.
