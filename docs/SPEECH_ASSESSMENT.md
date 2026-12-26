# Speech assessment and multilingual evidence — v0.3

[Documentation index](README.md) · [Evaluation](EVALUATION.md) · [API](API_AND_DATA_CONTRACTS.md) · [Sources](SOURCES.md)

## 1. Initial integration

The team reported successful live Azure Speech tests on a Central India (`centralindia`) Standard S0 resource. Use Azure Speech SDK and scripted/reference-text assessment. The reported settings were HundredMark, Phoneme granularity, enable_miscue=True; default/SAPI alphabet is recommended based on tests. Configure the actual target locale per attempt. Record SDK version, configuration, locale, endpoint/region, test mode, voice and timestamps for reproducibility.

The provider measures speech; the deterministic adapter preserves provider results. AMA investigates assessment evidence and historical patterns; FL receives the complete normalized current session (not raw audio/JSON) plus a compact past learner report to communicate understandable feedback. UMA only extracts facts and corrections from the user's natural reply; it does not rescore speech. All three roles use shared scoped knowledge, but FL cannot write and a user statement does not rewrite original scores. No LLM-generated score should be mistaken for provider measurement.

## 2. What the JSON actually represents

### Recording / recognition level

| Field | Meaning | Implementation rule |
|---|---|---|
| Id | Provider result ID | Trace/debug; not authoritative user identity |
| RecognitionStatus | Recognition result state | Accept valid success; cancellation/no-match handled separately |
| Offset | Start within audio | Convert documented ticks (100 ns) to milliseconds by dividing by 10,000 when SDK returns ticks; preserve original units |
| Duration | Length of recognized portion | Calculate recognized speech duration; not necessarily full clip length |
| Channel | Audio channel index if available | Preserve nullable |
| DisplayText | Formatted recognized output | Show learner what was recognized; punctuation may differ |
| SNR | Signal-to-noise ratio in dB, if returned | Quality signal, not pronunciation or confidence |
| NBest | Candidate recognition results | Read selected candidate safely; don't assume present on failure |

### Utterance level (typically NBest[0])

| Field | Meaning | Use |
|---|---|---|
| Confidence | ASR recognition confidence if provided | Recognition quality signal; not normalized pronunciation certainty; avoid single global cutoff |
| Lexical | Lexical representation of recognized words | Candidate for transcript alignment |
| ITN | Inverse text normalization | Written representation of spoken numbers etc.; may alter text |
| MaskedITN | Normalized text with masking where applicable | Optional field; avoid unsafe assumptions |
| Display | Formatted recognized candidate | UI; not necessarily exact lexical tokenization |
| PronunciationAssessment | Aggregate metric object | Preserve supported fields separately |

### Aggregate metrics

| Metric | Meaning |
|---|---|
| AccuracyScore | Provider estimate of pronunciation accuracy relative to the expected target |
| FluencyScore | Provider estimate of fluency, including speech continuity/pauses |
| CompletenessScore | Extent of the reference text spoken/recognized in scripted assessment |
| PronScore | Provider aggregate pronunciation score, derived from supported component scores under its scoring policy |
| ProsodyScore | Prosodic information if available for supported configuration/locale; not reported here |

Scores are in the configured HundredMark scale. Do not add/remove penalties or reconstruct PronScore by assuming a universal formula. Missing values are null; real zero is zero. Use bounded heuristic thresholds only after local human calibration.

### Word and subword level

| Field | Meaning and limitation |
|---|---|
| Words[].Word | Provider word/token; segmentation differs by language; may contain punctuation |
| Words[].PronunciationAssessment.AccuracyScore | Word-level score, may be absent for omission |
| Words[].PronunciationAssessment.ErrorType | Provider classification such as None, Mispronunciation, Omission or Insertion; retain original flag, not definitive ground truth |
| Words[].Offset / Duration | Audio alignment for the recognized word when provided; omitted words may lack offsets |
| Syllables[] | Optional group entries with timing/score and possibly Syllable/Grapheme labels |
| Grapheme | Written fragment/orthographic representation, not automatically a phoneme or true syllable |
| Phonemes[] | Subword assessment slots with score and optional label, timing and index |
| Phoneme | Provider phoneme name/representation when present; empty string means unavailable, not a silent sound or guessed phoneme |

## 3. Capability matrix (reported SAPI tests)

Detailed durations/scores/counts are in [EVALUATION.md](EVALUATION.md). This is observed coverage for the supplied examples; it is not a guarantee for every word/configuration.

| Locale | Word labels | Syllables key | Grapheme labels | Named syllables | Named phoneme labels | UI / memory behavior |
|---|---|---|---|---|---|---|
| en-US | Yes | Present | 16/16 | 16/16 | 40/40 | Named phoneme and grouped feedback, when returned |
| ko-KR | Yes | Present | 0/5 | 0/5 | 0/28 | Word-first, unnamed timed slots |
| zh-CN | Yes | Present | 7/7 | 0/7 | 8/8 | Preserve tone-numbered provider labels and graphemes, not universal IPA |
| ja-JP | Yes | Present | 0/11 | 0/11 | 0/21 | Word/token first, unnamed slots, segmentation-aware |
| fr-FR | Yes | Present | 7/9 | 0/9 | 0/27 | Written-fragment feedback; no named sounds |
| de-DE | Yes | Present | 10/10 | 0/10 | 0/26 | Written-fragment feedback; no named sounds |
| es-ES | Yes | Present | 11/11 | 0/11 | 0/23 | Written-fragment feedback; no named sounds |
| ru-RU | Yes | Missing | N/A | N/A | 0/29 | Word-first, unnamed slots |
| fa-IR (experimental) | Yes | Missing | N/A | N/A | 0/23 | Guard omission/missing fields; experimental |
| ar-SA | Yes | Present | 0/3 | 0/3 | 0/17 | Word-first; respect locale/dialect and weak mispronunciation flags |
| ps-AF (experimental) | Yes | Missing | N/A | N/A | 0/31 | Word-first; confidence quirk; experimental |
| hi-IN | Yes | Present | 0/9 | 0/9 | 0/24 | Word-first; normalize punctuation carefully |

Microsoft's published feature documentation identifies named phonemes for en-US (IPA/SAPI) and zh-CN (SAPI), and named syllable grouping for en-US. The observed grapheme fragments in European-language responses are not proof of full official named phoneme or syllable support. Persian and Pashto produced successful responses in supplied tests despite not being listed in the official pronunciation assessment locale table checked for this document. Mark them experimental, feature-test at runtime, and do not market guaranteed official support.

## 4. Normalizer contract

- Map text, score, start/end, source and coverage to provider-neutral data; keep original JSON or minimized snapshot as policy permits.
- Separate raw provider glyphs, normalized text, phoneme identity, alphabet and timing units.
- Preserve absent arrays (capability unknown/not returned), empty arrays (returned no entries), and arrays of unlabeled scored slots as distinct cases.
- Normalize missing values to null, not zero; distinguish an explicit zero score from an omitted field.
- Keep original Unicode text; apply NFC for stable comparison, locale-aware punctuation removal only in a separate comparison field.
- Preserve per-word/timed order and reference mapping. CJK tokenization and Arabic/Persian/Pashto/Hindi punctuation attachment require locale-specific alignment.
- Store `label_source` (provider_named, written_fragment, unlabeled_slot, expected_from_lexicon, human_annotated); never present expected labels as observed.
- Persist locale/config/provider/version per assessment. Include response-level capability flags based on actual fields, not a language family assumption.
- Provide provider errors and explicit canceled/no-speech status without fabricated scores.
- Synthesize TTS only for testing; real learning sessions use authorized user audio.
- For longer passages, segment or use a properly tested continuous flow; do not assume single-utterance recognition covers unlimited recording length. Validate miscue behavior in chosen mode.

## 5. Handling insertion and omission

The supplied scenario test detected omissions reliably on the tested synthetic cases but insertion flags were generally absent or inaccurate. Build a parallel **textual alignment check** using reference vs recognized lexical transcript, a locale-aware tokenizer and edit-distance alignment. Store the resulting candidate insertion/deletion/substitution events separately from Azure flags with source `transcript_alignment`, mapping positions where available. Do not claim this detects actual spoken errors perfectly: ASR transcript errors, punctuation and token segmentation also affect alignment. Validate aligner output against human-labeled examples before showing confident insertion labels. If possible, independently recognize without reference bias as an optional calibrated diagnostic; this costs additional API calls and is not P0.

## 6. Can repeated words reveal missing phonetics?

Yes, a hypothesis can be formed statistically from overlapping word features, but repeated low scores alone do not identify the exact sound that was mispronounced or its substitution. Distinguish four levels:

1. **Observed:** Azure returned low scores/timing for a word or unlabeled slot.
2. **Expected:** a locale-specific lexicon/G2P predicts target phonetic features from the reference; pronunciation variants, sandhi, liaison and context matter.
3. **Inferred:** repeated comparable observations across words that share a feature, and control words without it, suggest a potential difficulty. Use distinct attempts, account for speed, recording quality, difficulty and co-occurring sounds; report uncertainty.
4. **Validated:** an appropriate acoustic alignment/model or qualified human annotator confirms a sound-level observation. A forced alignment is not itself proof of correct phoneme identity or substitution; validate its errors.

### Proposed research workflow

- Prepare a linguist-reviewed list of words with target contrasts and anchor phrases.
- Obtain target pronunciation variants using a reliable, licensed lexicon/G2P tool for the locale; store version and uncertainty.
- Align expected units to available timing only if a suitable algorithm is validated; if lengths differ or mappings are ambiguous, keep unmapped.
- Aggregate evidence across distinct sessions and contrasting feature contexts. Consider co-occurrence; a feature present in every low-scoring item may be confounded with another feature.
- Choose contrastive exercises (including matched controls) to test hypotheses and compare outcomes.
- Collect expert annotations/audio under consent for independent verification; calibrate model-specific scores and measure false discovery.

Example: for Korean, final consonants and sound-change rules can be expected from a text representation. If many low-scored words contain one feature, that raises a candidate hypothesis, not an observed exact articulation error. AMA can propose further diagnostic examples and FL should qualify the explanation; UMA records learner disputes/preferences without treating them as acoustic ground truth. A text-only LLM cannot replace acoustic observation.

Future research may use forced alignment, phonetic lexicons, acoustic embeddings or fine-tuning a small error predictor where data supports it. Do not add unvalidated guessed labels into the core provider output.

