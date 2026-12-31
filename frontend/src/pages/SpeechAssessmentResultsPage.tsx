import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { SlideOutDrawer } from '../components/layout/SlideOutDrawer';
import { PronunciationRing } from '../components/results/PronunciationRing';
import { useAuth } from '../context/AuthContext';
import type { AssessmentResultHandoff } from './ReadingAssessmentPage';
import type { NormalizedWord } from '../services/api';

const RESULT_STORAGE_KEY = 'voxtrace_assessment_result';
const RECENT_RESULTS_KEY = 'voxtrace_recent_results';
const HANDOFF_STORAGE_KEY = 'voxtrace_practice_handoff';

type WordStatus = 'correct' | 'improve' | 'neutral';

interface ClassifiedWord {
  word: NormalizedWord;
  status: WordStatus;
  badgeLabel: string;
  phonemeSummary: string;
  note: string;
}

function readStoredResult(ownerId?: string): AssessmentResultHandoff | null {
  try {
    const raw = sessionStorage.getItem(RESULT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AssessmentResultHandoff;
    if (!parsed?.assessment?.metrics || !parsed?.session?.session_id) return null;
    if (ownerId && parsed.session.owner_id && parsed.session.owner_id !== ownerId) return null;
    return parsed;
  } catch {
    return null;
  }
}

function classifyWord(word: NormalizedWord): ClassifiedWord {
  const err = word.error_type && word.error_type !== 'None' ? word.error_type : null;
  const acc = word.accuracy;

  let status: WordStatus = 'neutral';
  let badgeLabel = 'NEUTRAL';
  if (word.memory_eligible === false) {
    badgeLabel = 'REVIEW TRANSCRIPT';
  } else if (err || (acc !== null && acc < 75)) {
    status = 'improve';
    badgeLabel = 'NEEDS IMPROVEMENT';
  } else if (acc !== null && acc >= 75) {
    status = 'correct';
    badgeLabel = 'ACCURATE';
  }

  const namedPhonemes = (word.phonemes ?? [])
    .map((p) => p.label)
    .filter((lbl): lbl is string => Boolean(lbl && lbl.trim()));

  const phonemeSummary =
    namedPhonemes.length > 0
      ? `/${namedPhonemes.join(' ')}/`
      : acc !== null
        ? `Accuracy ${Math.round(acc)}%`
        : 'Unscored';

  const noteParts: string[] = [];
  if (word.memory_eligible === false) {
    noteParts.push('Not eligible for persistent pronunciation memory; check the transcript and audio.');
  }
  if (err) {
    noteParts.push(`Flagged as ${err.toLowerCase()}.`);
  }
  if (acc !== null) {
    noteParts.push(`Word accuracy: ${Math.round(acc)}%.`);
  } else {
    noteParts.push('No word-level accuracy score returned by the speech provider.');
  }
  if (namedPhonemes.length === 0 && (word.phonemes?.length ?? 0) > 0) {
    noteParts.push('Provider returned timed subword slots without named phoneme labels.');
  }

  return {
    word,
    status,
    badgeLabel,
    phonemeSummary,
    note: noteParts.join(' '),
  };
}

function saveResultForProgress(result: AssessmentResultHandoff) {
  try {
    const raw = localStorage.getItem(RECENT_RESULTS_KEY);
    const existing: AssessmentResultHandoff[] = raw ? JSON.parse(raw) : [];
    const ownerId = result.session.owner_id;
    const sameOwner = existing.filter(
      (item) =>
        item.session?.owner_id === ownerId &&
        item.assessment?.assessment_id !== result.assessment.assessment_id
    );
    const otherOwners = existing.filter((item) => item.session?.owner_id !== ownerId);
    const next = [result, ...sameOwner.slice(0, 19), ...otherOwners];
    localStorage.setItem(RECENT_RESULTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function SpeechAssessmentResultsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { effectiveUserId } = useAuth();

  const routerResult = (
    location.state as { assessmentResult?: AssessmentResultHandoff } | null
  )?.assessmentResult;

  const result = useMemo<AssessmentResultHandoff | null>(() => {
    const candidate = routerResult ?? readStoredResult(effectiveUserId);
    if (!candidate?.assessment?.metrics || !candidate?.session?.session_id) return null;
    return candidate;
  }, [routerResult, effectiveUserId]);

  useEffect(() => {
    if (result) {
      saveResultForProgress(result);
    }
  }, [result]);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const openMenuBtnRef = useRef<HTMLButtonElement | null>(null);

  const classifiedWords = useMemo<ClassifiedWord[]>(() => {
    if (!result?.assessment?.words) return [];
    return result.assessment.words.map(classifyWord);
  }, [result]);

  const defaultSelectedIndex = useMemo(() => {
    const firstImprove = classifiedWords.findIndex((w) => w.status === 'improve');
    return firstImprove >= 0 ? firstImprove : 0;
  }, [classifiedWords]);

  const [selectedWordIndex, setSelectedWordIndex] = useState<number>(defaultSelectedIndex);

  useEffect(() => {
    setSelectedWordIndex(defaultSelectedIndex);
  }, [defaultSelectedIndex]);

  const handleCloseMenu = (restoreFocus = true) => {
    setIsMenuOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => openMenuBtnRef.current?.focus({ preventScroll: true }));
    }
  };

  if (!result) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen flex flex-col justify-between bg-light-surface text-light-on-surface font-body antialiased">
          <SlideOutDrawer
            isOpen={isMenuOpen}
            onClose={handleCloseMenu}
            contextLabel="Assessment Results"
            contextValue="No active report"
            contextDescription="Complete a reading assessment to view pronunciation scores, word analysis, and AI feedback."
            primaryCtaLabel="Practice Setup"
            primaryCtaTo="/practice"
            secondaryCtaLabel="Reading Assessment"
            secondaryCtaTo="/practice"
          />

          <PageHeader
            ref={openMenuBtnRef}
            onOpenMenu={() => setIsMenuOpen(true)}
            isMenuOpen={isMenuOpen}
            sessionIndicator="RESULTS · NO REPORT"
            withBorder
          />

          <main className="flex-1 flex flex-col items-center justify-center px-page-margin-mobile md:px-page-margin py-section-sm">
            <div className="max-w-xl w-full border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl md:p-gutter-2xl rounded-sm flex flex-col gap-gutter-lg">
              <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                NO ASSESSMENT DATA FOUND
              </span>
              <h1 className="font-display text-headline-lg text-forest-green text-balance">
                Complete a reading session first.
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Speech assessment results appear here right after you record and submit a reading passage.
              </p>
              <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-sm">
                <Link
                  to="/practice"
                  className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-forest-green text-on-forest-green px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary"
                >
                  <span>Configure Practice</span>
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
                <Link
                  to="/assess"
                  className="inline-flex items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant px-gutter-lg py-gutter-md font-label text-label-lg text-light-on-surface hover:bg-light-surface-container"
                >
                  <span>Go to Reading Assessment</span>
                </Link>
              </div>
            </div>
          </main>

          <footer className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md border-t border-light-outline-variant/60">
            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
              VOXTRACE · SPEECH ASSESSMENT RESULTS
            </span>
            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
              © 2026 VOXTRACE
            </span>
          </footer>
        </div>
      </MotionConfig>
    );
  }

  const { assessment, feedback, amaJob } = result;
  const estimated = assessment.source?.config?.recognition_mode === 'continuous' ||
    Object.values(assessment.metric_sources ?? {}).includes('voxtrace_derived');
  const alignmentCandidates = assessment.transcript_alignment_candidates ?? [];
  const pronScore = assessment.metrics.pronunciation;
  const accScore = assessment.metrics.accuracy;
  const compScore = assessment.metrics.completeness;

  const accuracyPct = accScore === null ? 0 : Math.max(0, Math.min(100, Math.round(accScore)));
  const completenessPct =
    compScore === null ? 0 : Math.max(0, Math.min(100, Math.round(compScore)));

  const strongWords = classifiedWords
    .filter((w) => w.status === 'correct')
    .sort((a, b) => (b.word.accuracy ?? 0) - (a.word.accuracy ?? 0))
    .slice(0, 4)
    .map((w) => w.word.surface);

  const improveWords = classifiedWords
    .filter((w) => w.status === 'improve')
    .slice(0, 4)
    .map((w) => ({
      surface: w.word.surface,
      error: w.word.error_type && w.word.error_type !== 'None' ? w.word.error_type : null,
      accuracy: w.word.accuracy,
    }));

  const activeWord = classifiedWords[selectedWordIndex] ?? null;

  const difficultyDisplay =
    result.difficulty.charAt(0).toUpperCase() + result.difficulty.slice(1);
  const reportTitle =
    result.title ||
    (result.topic ? `${result.topic} · Reading Report` : `${result.languageLabel} Reading Report`);

  const handlePracticeAgainSamePassage = () => {
    const existingPassage = result.session?.passage;
    const samePassageHandoff = {
      locale: result.locale,
      languageLabel: result.languageLabel,
      difficulty: result.difficulty,
      topic: result.topic,
      length: 'Medium',
      target_length_words: Math.max(6, result.totalWords || 18),
      title: result.title || `${result.languageLabel} Reading Practice`,
      generatedPassage: {
        passage_id: existingPassage?.passage_id || `retry-${Date.now()}`,
        locale: result.locale,
        difficulty: result.difficulty,
        text: result.passageText || existingPassage?.text || '',
        meaning_en: result.meaningEn ?? existingPassage?.meaning_en ?? null,
        target_features: [],
        rationale: null,
        based_on_revision: result.session?.memory_revision ?? 0,
        referenced_memory_ids: [],
        provider: 'same_passage_retry',
        model_id: 'same_passage_retry',
        latency_ms: 0,
        used_fallback: false,
        status: 'succeeded',
      },
    };
    try {
      sessionStorage.setItem(HANDOFF_STORAGE_KEY, JSON.stringify(samePassageHandoff));
    } catch {
      // ignore storage errors
    }
    navigate(`/assess?locale=${encodeURIComponent(result.locale)}&difficulty=${encodeURIComponent(result.difficulty)}`, {
      state: { practiceHandoff: samePassageHandoff },
    });
  };

  const handleGenerateNewPassage = () => {
    try {
      sessionStorage.removeItem(HANDOFF_STORAGE_KEY);
    } catch {
      // ignore
    }
    navigate('/practice', { state: { fresh: true } });
  };

  const handleTalkToAiCoach = () => {
    if (result) {
      try {
        sessionStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify(result));
      } catch {
        // ignore storage errors
      }
      saveResultForProgress(result);
    }
    navigate('/ai-coach', {
      state: result ? { assessmentResult: result, fromResults: true } : { fromResults: true },
    });
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col justify-between bg-light-surface text-light-on-surface font-body antialiased selection:bg-acid-lime selection:text-on-acid-lime">
        <SlideOutDrawer
          isOpen={isMenuOpen}
          onClose={handleCloseMenu}
          contextLabel="Assessment Report"
          contextValue={`${result.languageLabel} · ${difficultyDisplay}`}
          contextDescription="Review word-level pronunciation clarity, editorial AI insights, and your next targeted speaking focus."
          primaryCtaLabel="Practice Again"
          primaryCtaTo="/practice"
          secondaryCtaLabel="View Progress"
          secondaryCtaTo="/progress"
        />

        <header className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-sm md:py-gutter-md flex items-center justify-between gap-gutter-md border-b border-light-outline-variant/60">
          <Link
            to="/"
            className="font-mono text-mono-md uppercase tracking-widest text-light-on-surface flex items-center gap-gutter-sm transition-opacity duration-state-change hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
          >
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-forest-green" aria-hidden="true" />
            <span>VOXTRACE</span>
          </Link>

          <div className="flex items-center gap-gutter-md md:gap-gutter-lg">
            <span className="hidden sm:inline font-mono text-mono-sm uppercase tracking-wider text-light-on-surface-variant tabular-nums">
              {result.languageLabel.toUpperCase()} · {result.difficulty.toUpperCase()}
              {feedback ? ` · REV ${feedback.based_on_revision}` : ''}
            </span>
            <button
              ref={openMenuBtnRef}
              id="open-menu-btn"
              type="button"
              aria-expanded={isMenuOpen}
              aria-controls="nav-overlay"
              onClick={() => setIsMenuOpen(true)}
              className="inline-flex items-center gap-gutter-xs rounded-full border border-light-outline-variant bg-transparent px-gutter-md py-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
            >
              <span>MENU</span>
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                add
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1040px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-2xl md:py-section-sm flex flex-col gap-gutter-2xl md:gap-section-sm">
          {/* 1 & 2. MAIN RESULT (PRONUNCIATION RING) + ACCURACY & COMPLETENESS */}
          <motion.section
            aria-labelledby="results-heading"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center text-center gap-gutter-xl pb-gutter-2xl border-b border-light-outline-variant"
          >
            <div className="flex flex-col items-center gap-gutter-xs">
              <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant inline-flex items-center gap-gutter-xs">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green"
                  aria-hidden="true"
                />
                <span>
                  SPEECH ASSESSMENT · {assessment.status === 'succeeded' ? 'REPORT' : assessment.status.toUpperCase()}
                </span>
              </span>
              <h1
                id="results-heading"
                className="font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance"
              >
                {reportTitle}
              </h1>
            </div>

            <PronunciationRing score={pronScore} />
            {estimated && (
              <p className="font-body text-body-sm text-light-on-surface-variant max-w-lg">
                Estimated whole-recording scores from Azure segment data. Accuracy covers aligned scored words;
                completeness is reference transcript coverage, and fluency estimates speech continuity.
              </p>
            )}

            {/* Supporting Metrics: Accuracy & Completeness ONLY */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-lg grid grid-cols-2 gap-gutter-xl pt-gutter-sm"
            >
              <div className="flex flex-col items-center gap-gutter-sm">
                <div className="flex items-baseline gap-gutter-sm">
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    ACCURACY
                  </span>
                  <span className="font-headline text-headline-sm text-light-on-surface tabular-nums">
                    {accScore !== null ? `${accuracyPct}%` : 'N/A'}
                  </span>
                </div>
                <div
                  className="w-32 h-1 rounded-full bg-light-surface-variant overflow-hidden"
                  aria-hidden="true"
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${accuracyPct}%` }}
                    transition={{ duration: 0.9, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full rounded-full bg-forest-green"
                  />
                </div>
              </div>

              <div className="flex flex-col items-center gap-gutter-sm">
                <div className="flex items-baseline gap-gutter-sm">
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    {estimated ? 'REFERENCE COVERAGE' : 'COMPLETENESS'}
                  </span>
                  <span className="font-headline text-headline-sm text-light-on-surface tabular-nums">
                    {compScore !== null ? `${completenessPct}%` : 'N/A'}
                  </span>
                </div>
                <div
                  className="w-32 h-1 rounded-full bg-light-surface-variant overflow-hidden"
                  aria-hidden="true"
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${completenessPct}%` }}
                    transition={{ duration: 0.9, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full rounded-full bg-forest-green"
                  />
                </div>
              </div>
            </motion.div>

            {assessment.error && (
              <p className="font-mono text-mono-sm text-light-error">{assessment.error}</p>
            )}
          </motion.section>

          {/* 3. WORD-LEVEL ANALYSIS */}
          <motion.section
            aria-labelledby="word-story-heading"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-gutter-lg pb-gutter-2xl border-b border-light-outline-variant"
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
              <h2
                id="word-story-heading"
                className="font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance"
              >
                Every word tells a story.
              </h2>

              <div className="flex flex-wrap items-center gap-gutter-md">
                <span className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface-variant">
                  <span
                    className="w-2.5 h-2.5 rounded-sm bg-light-secondary-container border border-forest-green/40"
                    aria-hidden="true"
                  />
                  <span>ACCURATE</span>
                </span>
                <span className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface-variant">
                  <span
                    className="w-2.5 h-2.5 rounded-sm bg-acid-lime/60 border border-forest-green"
                    aria-hidden="true"
                  />
                  <span>NEEDS IMPROVEMENT</span>
                </span>
                <span className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface-variant">
                  <span
                    className="w-2.5 h-2.5 rounded-sm bg-transparent border border-light-outline-variant"
                    aria-hidden="true"
                  />
                  <span>NEUTRAL</span>
                </span>
              </div>
            </div>

            {classifiedWords.length > 0 ? (
              <>
                <p
                  id="annotated-passage"
                  className="font-headline text-headline-md text-light-on-surface leading-relaxed text-pretty"
                >
                  {classifiedWords.map((item, idx) => {
                    const isActive = idx === selectedWordIndex;
                    const colorClasses =
                      item.status === 'correct'
                        ? 'text-forest-green bg-light-secondary-container/45 hover:bg-light-secondary-container/70'
                        : item.status === 'improve'
                          ? 'text-light-on-surface bg-acid-lime/45 border-b border-forest-green hover:bg-acid-lime/70'
                          : 'text-light-on-surface hover:bg-light-surface-container';

                    return (
                      <span key={`${item.word.index}-${item.word.surface}`}>
                        <button
                          type="button"
                          onClick={() => setSelectedWordIndex(idx)}
                          onMouseEnter={() => setSelectedWordIndex(idx)}
                          onFocus={() => setSelectedWordIndex(idx)}
                          className={`passage-word ${colorClasses} ${isActive ? 'is-active' : ''}`}
                        >
                          {item.word.surface}
                        </button>
                        {idx < classifiedWords.length - 1 ? ' ' : ''}
                      </span>
                    );
                  })}
                </p>

                {activeWord && (
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`${activeWord.word.index}-${activeWord.word.surface}`}
                      id="word-detail-bar"
                      aria-live="polite"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container-low px-gutter-lg py-gutter-md"
                    >
                      <div className="flex flex-wrap items-baseline gap-gutter-md">
                        <span id="detail-word" className="font-title text-title-lg text-forest-green">
                          {activeWord.word.surface}
                        </span>
                        <span
                          id="detail-ipa"
                          className="font-mono text-mono-sm text-light-on-surface-variant"
                        >
                          {activeWord.phonemeSummary}
                        </span>
                        <span
                          id="detail-badge"
                          className={`font-mono text-mono-sm uppercase px-gutter-sm py-gutter-xs rounded-full ${
                            activeWord.status === 'improve'
                              ? 'bg-acid-lime text-on-acid-lime'
                              : activeWord.status === 'correct'
                                ? 'bg-light-secondary-container text-forest-green'
                                : 'bg-light-surface-container text-light-on-surface-variant'
                          }`}
                        >
                          {activeWord.badgeLabel}
                        </span>
                      </div>
                      <p
                        id="detail-note"
                        className="font-body text-body-md text-light-on-surface-variant text-balance"
                      >
                        {activeWord.note}
                      </p>
                    </motion.div>
                  </AnimatePresence>
                )}

                {!result.assessment.coverage?.named_phoneme && (
                  <p className="font-mono text-mono-sm text-light-on-surface-variant">
                    {result.assessment.coverage?.grapheme_labels
                      ? `Note: ${result.languageLabel} reports word-level accuracy and grapheme labels only — named phoneme labels are not provided by Azure Speech.`
                      : `Note: ${result.languageLabel} reports word-level accuracy only — named phoneme labels are not provided by Azure Speech for this language.`}
                  </p>
                )}
              </>
            ) : (
              <p className="font-body text-body-md text-light-on-surface-variant">
                No word-level tokens were returned for this attempt.
              </p>
            )}
          </motion.section>

          {/* 4. AI-GENERATED FEEDBACK */}
          <motion.section
            aria-labelledby="insights-heading"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.56, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-gutter-xl pb-gutter-2xl border-b border-light-outline-variant"
          >
            <div className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <h2
                  id="insights-heading"
                  className="font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance"
                >
                  Your speaking insights.
                </h2>
                {feedback?.used_fallback && (
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    FALLBACK
                  </span>
                )}
              </div>

              <p className="font-body text-body-lg text-light-on-surface max-w-prose text-pretty">
                {feedback?.invalidated
                  ? 'This feedback referenced deleted memory and has been invalidated.'
                  : feedback?.feedback_text ||
                    'Feedback generation was unavailable for this attempt. Your acoustic scores above reflect the speech provider evaluation.'}
              </p>

              {feedback?.limitations && feedback.limitations.length > 0 && (
                <p className="font-mono text-mono-sm text-light-on-surface-variant">
                  {feedback.limitations.join(' · ')}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-2xl pt-gutter-sm">
              {/* What you did well */}
              <div className="flex flex-col gap-gutter-md border-t border-light-outline-variant pt-gutter-lg">
                <span className="font-mono text-mono-sm uppercase text-forest-green inline-flex items-center gap-gutter-xs">
                  <span className="w-2 h-2 rounded-full bg-forest-green" aria-hidden="true" />
                  <span>WHAT YOU DID WELL</span>
                </span>
                <ul className="flex flex-col gap-gutter-md">
                  {strongWords.length > 0 ? (
                    <li className="flex items-start gap-gutter-sm">
                      <span
                        className="font-mono text-mono-sm text-forest-green pt-1 tabular-nums"
                        aria-hidden="true"
                      >
                        01
                      </span>
                      <p className="font-body text-body-md text-light-on-surface text-pretty">
                        Clear pronunciation on{' '}
                        {strongWords.map((w, i) => (
                          <span key={`${w}-${i}`}>
                            <span className="text-forest-green font-medium">{w}</span>
                            {i < strongWords.length - 1 ? ', ' : '.'}
                          </span>
                        ))}
                      </p>
                    </li>
                  ) : (
                    <li className="flex items-start gap-gutter-sm">
                      <span
                        className="font-mono text-mono-sm text-forest-green pt-1 tabular-nums"
                        aria-hidden="true"
                      >
                        01
                      </span>
                      <p className="font-body text-body-md text-light-on-surface text-pretty">
                        Session attempt recorded ({result.recognizedWords} / {result.totalWords} live words matched).
                      </p>
                    </li>
                  )}
                  {compScore !== null && (
                    <li className="flex items-start gap-gutter-sm">
                      <span
                        className="font-mono text-mono-sm text-forest-green pt-1 tabular-nums"
                        aria-hidden="true"
                      >
                        02
                      </span>
                      <p className="font-body text-body-md text-light-on-surface text-pretty">
                        {compScore === null ? 'Reference coverage unavailable.' : estimated
                          ? `Estimated transcript reference coverage: ${completenessPct}%.`
                          : `Passage completeness measured at ${completenessPct}% across the target reference.`}
                      </p>
                    </li>
                  )}
                </ul>
              </div>

              {/* What could be improved */}
              <div className="flex flex-col gap-gutter-md border-t border-light-outline-variant pt-gutter-lg">
                <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant inline-flex items-center gap-gutter-xs">
                  <span
                    className="w-2 h-2 rounded-full bg-acid-lime border border-forest-green"
                    aria-hidden="true"
                  />
                  <span>WHAT COULD BE IMPROVED</span>
                </span>
                <ul className="flex flex-col gap-gutter-md">
                  {improveWords.length > 0 ? (
                    improveWords.slice(0, 2).map((item, idx) => (
                      <li key={`${item.surface}-${idx}`} className="flex items-start gap-gutter-sm">
                        <span
                          className="font-mono text-mono-sm text-light-on-surface-variant pt-1 tabular-nums"
                          aria-hidden="true"
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <p className="font-body text-body-md text-light-on-surface text-pretty">
                          Review <span className="text-forest-green font-medium">{item.surface}</span>
                          {item.error ? ` (${item.error})` : ''}
                          {item.accuracy !== null ? ` — ${Math.round(item.accuracy)}% word accuracy.` : '.'}
                        </p>
                      </li>
                    ))
                  ) : (
                    <li className="flex items-start gap-gutter-sm">
                      <span
                        className="font-mono text-mono-sm text-light-on-surface-variant pt-1 tabular-nums"
                        aria-hidden="true"
                      >
                        01
                      </span>
                      <p className="font-body text-body-md text-light-on-surface text-pretty">
                        {assessment.warnings?.[0] ||
                          'No specific low-scoring words were flagged in this recording.'}
                      </p>
                    </li>
                  )}
                </ul>
              </div>
            </div>
          </motion.section>

          {alignmentCandidates.length > 0 && (
            <section className="rounded-xl border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
              aria-label="Possible transcript differences">
              <h2 className="font-headline text-headline-sm text-forest-green">Possible transcript differences</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                These are alignment findings, not confirmed pronunciation errors. Check the transcript against your recording.
                {assessment.alignment_summary?.unit === 'character' && ' Alignment uses character-level coverage.'}
              </p>
              <ul className="flex flex-col gap-gutter-sm">
                {alignmentCandidates.map((candidate, index) => (
                  <li key={index} className="font-body text-body-md">
                    <span className="font-medium">{candidate.op === 'delete' ? 'Possible omission' :
                      candidate.op === 'insert' ? 'Possible insertion' : 'Possible substitution'}</span>
                    {' — '}{candidate.reference_tokens.join(' ') || '∅'} → {candidate.recognized_tokens.join(' ') || '∅'}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 4B. AI COACH INVITATION */}
          <motion.section
            aria-labelledby="ai-coach-invite-heading"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.63, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-xl border border-light-outline-variant bg-light-surface-container-low p-gutter-lg md:p-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-lg"
          >
            <div className="flex flex-col gap-gutter-sm max-w-prose">
              <span className="font-mono text-mono-sm uppercase text-forest-green inline-flex items-center gap-gutter-xs">
                <span
                  className="w-2 h-2 rounded-full bg-acid-lime border border-forest-green"
                  aria-hidden="true"
                />
                <span>AI COACH</span>
              </span>
              <h2
                id="ai-coach-invite-heading"
                className="font-display text-headline-md md:text-headline-lg text-forest-green text-balance"
              >
                Want to go a little deeper?
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty leading-relaxed">
                Your assessment is just the beginning. Continue the conversation with your AI Coach
                to explore your speaking feedback, understand your patterns, and personalize your
                future practice.
              </p>
            </div>

            <div className="shrink-0 md:self-center">
              <button
                type="button"
                onClick={handleTalkToAiCoach}
                className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-forest-green text-on-forest-green px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface-container-low"
              >
                <span>Talk to AI Coach →</span>
              </button>
            </div>
          </motion.section>

          {/* 5. NEXT PRACTICE RECOMMENDATION */}
          <motion.section
            aria-labelledby="next-focus-heading"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-gutter-md pb-gutter-2xl border-b border-light-outline-variant"
          >
            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
              RECOMMENDATION
            </span>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-start">
              <h2
                id="next-focus-heading"
                className="md:col-span-5 font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance"
              >
                Your next focus.
              </h2>
              <div className="md:col-span-7 flex flex-col gap-gutter-sm">
                <p className="font-title text-title-lg text-light-on-surface text-pretty">
                  {feedback?.next_suggestion || 'Continue practicing matched passages at your current level.'}
                </p>
                {amaJob && (
                  <p className="font-mono text-mono-sm text-light-on-surface-variant">
                    AMA MEMORY JOB · {amaJob.status.toUpperCase()}
                    {amaJob.committed_revision !== null
                      ? ` · COMMITTED REV ${amaJob.committed_revision}`
                      : ''}
                  </p>
                )}
              </div>
            </div>
          </motion.section>

          {/* 6. ACTIONS */}
          <motion.section
            aria-label="Next actions"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.82, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-lg"
          >
            <motion.div whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.985 }}>
              <button
                id="practice-again-same-btn"
                type="button"
                onClick={handlePracticeAgainSamePassage}
                className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-forest-green text-on-forest-green px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface"
              >
                <span>Practice Again</span>
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  refresh
                </span>
              </button>
            </motion.div>

            <div className="flex flex-wrap items-center gap-gutter-xl">
              <button
                type="button"
                onClick={handleGenerateNewPassage}
                className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-light-on-surface hover:text-forest-green border-b border-light-outline-variant hover:border-forest-green pb-0.5 transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
              >
                <span>Generate New Passage</span>
              </button>

              <Link
                to="/progress"
                className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-light-on-surface-variant hover:text-forest-green border-b border-transparent hover:border-forest-green pb-0.5 transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
              >
                <span>View Progress</span>
              </Link>
            </div>
          </motion.section>
        </main>

        <footer className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md border-t border-light-outline-variant/60">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            VOXTRACE · SPEECH ASSESSMENT RESULTS
          </span>
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            © 2026 VOXTRACE
          </span>
        </footer>
      </div>
    </MotionConfig>
  );
}
