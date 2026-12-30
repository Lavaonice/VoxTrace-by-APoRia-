# Post-hackathon ambition: longitudinal multilingual learner study — v0.5

[Documentation index](README.md) · [Evaluation](EVALUATION.md) · [Security and privacy](SECURITY_AND_PRIVACY.md)

> **v0.5 status note (29 December 2026):** VoxTrace's MVP (`main` @ `397ceef`) is live on localhost with Azure Speech (`centralindia`), SQLite WAL memory, Supabase Auth, and dual-provider LLMs (`OpenAI` + `OpenRouter`). Real human-learner collection remains **not started**; note that before recording passages longer than ~30 seconds, `backend/speech/azure_adapter.py` must migrate off single-shot `recognize_once_async()` (see [SPEECH_ASSESSMENT.md](SPEECH_ASSESSMENT.md)).

## 1. Why this matters

VoxTrace can grow beyond the hackathon into an empirical learning and speech-assessment research platform. The user's background in Korean at JNU and Data Science at IIT Madras, with relevant connections to EFLU, suggests a potential bridge between learners, language expertise and engineering. This is an opportunity, not confirmed recruitment access, an institutional collaboration or an approved research project.

JNU's School of Language, Literature and Culture Studies covers several foreign-language centers and linguistics. EFLU Hyderabad publicly lists Asian, European and Arabic language departments as well as phonetics and computational linguistics. Such departments are relevant for possible faculty collaboration and study design. Confirm actual course availability/campus and recruit through approved channels only.

The revised architecture allows a useful controlled comparison: an assessment memory agent updates objective/inferred learner patterns; a user memory agent extracts learner goals and corrections through natural replies; a fast read-only feedback model consumes their common report. This supports an evaluation of how **both** evidence-based and user-stated memory affect feedback. No real student data should go to an unapproved hosted model; see privacy/deployment.

## 2. Central research questions

- Does persistent memory make personalized practice recommendations more relevant than a stateless assessment?
- Does targeted practice lead to improvement on matched, held-out anchor tasks compared with non-adaptive practice?
- Which recurring word-level or speech-feature patterns can be estimated among learners with specific language backgrounds?
- Can unnamed timed subword scores plus linguistically justified target features identify useful diagnostic hypotheses without falsely claiming exact sound identity?
- How well do Azure measurements agree with independent human ratings, across locale/level/device and different accents?
- Does provider-independent memory preserve relevant learning state after a model switch?
- Do learner-supplied corrections and time-scoped goals reduce irrelevant personalization when combined with assessment memory? Compare assessment-only, user-fact-only and combined authorized history, keeping model/current session constant.
- Can a compact, open-weight model perform reliable evidence-grounded decision-making at lower compute cost than a larger model?

Do not equate memory retrieval quality with actual learning improvement. Those need different experiments and outcome measures.

## 3. Proposed staged roadmap

| Stage | Proposed target | Gate |
|---|---|---|
| Hackathon | Working synthetic/consented developer demo | Evidence pipeline, persistent authorized records, bounded agent, honest test results |
| Month 1 | Small feasibility pilot (e.g. 10–20 adult Korean learners) | Faculty/ethics/permissions first; real recordings, usability, consent, device quality and deletion checks |
| Months 2–3 | 50–100 learners across 1–3 well-supported languages if approved | Enough repeated anchor tasks, human annotation capacity and measured costs |
| Months 4–6 | Possible 100–300 learners, longitudinal study | Protocol, meaningful sample size/power analysis, reliable measurements and retention |
| Months 6–12 | Possible cross-university study and research output | Separate approvals, reproducible dataset/analysis, collaboration agreements and validated findings |

These are aspirational targets, not participant commitments. Start with Korean because of domain familiarity and known missing-label constraints; use English as a comparison where named phonemes are documented. Expand next to languages where you can recruit qualified reviewers and build reliable prompts, not merely because a locale returned a success code.

## 4. Participant protocol (draft, subject to approval)

1. Agree with faculty on an ethical and scientifically useful protocol; confirm permission and reviewer capacity, participant recruitment route and any institution-specific requirements. No grade-related coercion. Use adult volunteers initially.
2. Give a clear information sheet and purpose-specific consent before collection; separate product personalization, research retention, training and sharing.
3. Collect only minimal necessary demographics (e.g. self-reported target language, level, native-language background when relevant/consented), device/recording conditions, not student number or unnecessary identifying details in dataset.
4. Baseline: standardized anchor sentences and targeted contrastive word sets; use licensed or team-authored texts and linguist-reviewed reference pronunciations.
5. Repeat on spaced sessions and retain matched anchors; collect learner choices, scores, target features, uncertain observations, human annotations and intervention outcomes. Use comparable conditions and record changes.
6. Offer practice feedback and control over memory. Avoid ranking individuals publicly; explain scores are practice indicators.
7. Collect post-session usability/feedback and follow-up test; offer withdrawal procedure.
8. Split identification/consent records from research pseudonyms; privately store audio only when consented and approved. Review redaction and access regularly.
9. Use independent qualified reviewers to assess a sampled subset, with disagreement resolution and inter-rater reliability checks.
10. Report attrition, missing data, recording quality, biases, negative findings and limits of generalization. Share only permitted aggregate outputs or separately approved datasets.

## 5. Dataset design and size projections

Illustrative schema: pseudonymous participant/session/attempt ID, locale, optional consented L1 and proficiency, passage/version, expected feature tags, raw or consented audio reference, sampling format, normalized provider metrics and capability flags, quality measures, role/model decision, user-reply-derived fact and its validity/source (only if consented), intervention, expert label/rater pseudonym, study phase and consent purpose. Store timestamp granularity suitable for research without exposing unnecessarily detailed personal activity. Keep providers and versions; isolate identity link in restricted store.

Assumption for estimates: 10 seconds per clip, 16 kHz mono, 16-bit PCM WAV (~32,000 bytes/second excluding small headers), complete sessions. Estimates exclude rejected attempts, JSON, backups, network and compressed format differences.

| Hypothetical cohort | Sessions/student | Sentences/session | Recordings | Audio hours | Raw PCM decimal GB |
|---|---:|---:|---:|---:|---:|
| 20 | 3 | 20 | 1,200 | 3.33 | 0.384 |
| 30 | 3 | 20 | 1,800 | 5.00 | 0.576 |
| 100 | 5 | 30 | 15,000 | 41.67 | 4.800 |
| 300 | 5 | 30 | 45,000 | 125.00 | 14.400 |

These are counts, not independent statistical sample sizes. Repeated recordings from the same speaker are correlated. Sample size must be justified based on endpoint, expected effect, within-speaker variation, clustering, attrition and desired power. Anchor recording design, expert annotation quality and follow-up completeness matter more than raw count.

## 6. Experimental design

### A. Measurement validation study

A stratified sample of diverse genuine authorized recordings, varying learners, levels, devices and prompts. Independently obtain expert ratings of intelligibility, fluency, omissions and relevant targeted contrasts using a rubric that distinguishes uncertainty. Where possible two blinded raters for a subset; report disagreement and reliability, e.g. appropriate ICC or weighted kappa based on scale/type. Compare Azure scores with expert scores using MAE, rank correlation, agreement analysis (not correlation alone), and precision/recall/F1 for discrete event detection. Report per-language, quality and proficiency group metrics with intervals and sample sizes. Use a held-out speaker test; avoid training/testing on segments of the same utterance or speaker. Do not generalize Azure's synthetic scores to learners without this.

### B. Memory retrieval and agent correctness

Build controlled longitudinal histories with labeled relevance, supporting and contradictory evidence, user corrections and distractor profiles; test old-evidence retrieval and isolation. Compare stateless vs retrieved vs full history where feasible; same model/policy otherwise. Measure precision@k, recall@k, citation validity, grounded claim rate, correction success, tool/JSON validity, token use and latency. Use actual alternate adapter to test portability. Measure AMA evidence retrieval and candidate grounding, UMA fact extraction/update/expiry/delete, cross-agent shared memory and FL output groundedness separately. Have independent reviewer assess intervention relevance and misleading feedback; log fallback.

### C. Adaptive practice learning outcomes

Design a consented parallel-group randomized or other justified controlled protocol, e.g. adaptive memory-driven practice vs fixed/non-adaptive practice with same time and comparable passages; use a matched baseline and new, held-out anchor tasks at post-test/follow-up. If crossover, account for carryover/order effects in study design. Blind human evaluators where possible. Predefine primary endpoint, sample size, attrition handling and analysis before collecting study data. Compare changes with participant-level clustering or mixed models where appropriate; avoid treating all recordings as independent. Report effect sizes, uncertainty and null/negative findings, not only improvement among completers. An observational pilot cannot establish causal learning benefit.

### D. Missing-label hypotheses and model research

Build candidate target-feature lexicon/phonological patterns; compare repeated low-score features against matched control features, with confounders tracked. Use authorized, independently labeled sound contrasts to verify whether the hypothesis holds. For any acoustic model development: choose appropriate open model/data licenses, speaker-disjoint train/validation/test and external benchmark if permitted; compare baseline and learned calibration/error predictors; quantify per-feature false positives/uncertainty and failure to align. An LLM plus Azure score alone cannot identify an acoustic substitution. Training on only Azure labels risks learning its errors; prefer independent human annotations.

## 7. Long-term technical roadmap

- **Phase A:** secure service, expert-reviewed content, calibration, robust memory and exports.
- **Phase B:** data collection with versioned annotation guidelines, quality checks, repeated anchor sets.
- **Phase C:** lightweight statistical predictors or regression/calibration model using independent ratings. Evaluate whether feature-level hypotheses are validated.
- **Phase D:** if enough approved data and compute, explore acoustic alignment/models or fine-tune a small model on an appropriately licensed task. Training is an offline controlled experiment, not live mutation of a model on every student's session. Track model version, rollback, evaluation and data withdrawal policy.
- **Phase E:** paper/preprint/report, reproducible code and permitted metrics, potential longer-term collaboration.

## 8. Infrastructure and sustainability

The initial hackathon uses hosted model adapters. A future 8 GiB CPU VM is a candidate to host AMA background inference only, not guaranteed class-scale capacity. Keep latency-sensitive FL hosted or in independently benchmarked runtime; UMA can scale separately with actual reply demand. Adopt measured queue throughput, rate limits, input/token cost, schedule test sessions and reserve Azure credits for speech and storage. If demand grows, measure before changing instance, splitting worker, using approved hosted inference or setting up batch processing. Do not collect real student data before verifying access, backup, withdrawal, model-provider processing and research permission. Compute budget is much smaller than the likely effort of human annotation and study administration.

## 9. Ethical and scientific claims

No claim of official JNU/EFLU partnership, approved research, released dataset, diagnostic accuracy, or learning efficacy at the hackathon stage. Institutional publications provide relevant context; contact supervisors and ethics offices for the correct procedure. The intended value is the combination of multilingual language-domain expertise, data science, validated memory-driven agent actions and a reproducible study — not sheer record count or a model trained on unverified synthetic labels.

