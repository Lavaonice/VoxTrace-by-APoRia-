import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { SlideOutDrawer } from '../components/layout/SlideOutDrawer';
import { formatDuration, useSpeechReadingSession } from '../hooks/useSpeechReadingSession';
import type { PracticeHandoffPayload } from './PracticeSetupPage';
import { useAuth } from '../context/AuthContext';
import {
  AgentJob,
  FeedbackResponse,
  NormalizedAssessment,
  SessionResponse,
  voxtraceApi,
} from '../services/api';
import { convertBlobToWav16kMono } from '../utils/audioToWav';

const HANDOFF_STORAGE_KEY = 'voxtrace_practice_handoff';
const RESULT_STORAGE_KEY = 'voxtrace_assessment_result';

const LANG_NAME_TO_LOCALE: Record<string, { locale: string; label: string }> = {
  english: { locale: 'en-US', label: 'English (US)' },
  'english-us': { locale: 'en-US', label: 'English (US)' },
  'english-uk': { locale: 'en-GB', label: 'English (UK)' },
  'english-india': { locale: 'en-IN', label: 'English (India)' },
  spanish: { locale: 'es-ES', label: 'Spanish (Spain)' },
  french: { locale: 'fr-FR', label: 'French' },
  german: { locale: 'de-DE', label: 'German' },
  korean: { locale: 'ko-KR', label: 'Korean' },
  chinese: { locale: 'zh-CN', label: 'Chinese (Simplified)' },
  japanese: { locale: 'ja-JP', label: 'Japanese' },
  hindi: { locale: 'hi-IN', label: 'Hindi' },
  arabic: { locale: 'ar-SA', label: 'Arabic (Saudi Arabia)' },
  russian: { locale: 'ru-RU', label: 'Russian' },
  persian: { locale: 'fa-IR', label: 'Persian' },
  pashto: { locale: 'ps-AF', label: 'Pashto' },
};

interface ActiveReadingContext {
  locale: string;
  languageLabel: string;
  difficulty: string;
  topic: string | null;
  title: string | null;
  passageId: string | null;
  passageSource: 'pg_generated' | 'curated' | 'fallback';
  text: string;
  meaningEn: string | null;
}

const FALLBACK_CONTEXTS: Record<string, ActiveReadingContext> = {
  'en-US': {
    locale: 'en-US',
    languageLabel: 'English (US)',
    difficulty: 'intermediate',
    topic: null,
    title: null,
    passageId: null,
    passageSource: 'fallback',
    text: 'The morning light moved steadily across the valley, warming the stone walls before the first travelers arrived at the station. Every conversation carries subtle rhythm, clear pauses, and deliberate emphasis that help listeners follow complex ideas without effort.',
    meaningEn: null,
  },
  'en-GB': {
    locale: 'en-GB',
    languageLabel: 'English (UK)',
    difficulty: 'intermediate',
    topic: null,
    title: null,
    passageId: null,
    passageSource: 'fallback',
    text: 'The morning light moved steadily across the square, warming the brick terrace before the first commuters gathered near the platform. Clear phrasing, unhurried pauses, and natural rhythm help listeners follow every detail with ease.',
    meaningEn: null,
  },
  'en-IN': {
    locale: 'en-IN',
    languageLabel: 'English (India)',
    difficulty: 'intermediate',
    topic: null,
    title: null,
    passageId: null,
    passageSource: 'fallback',
    text: 'Each morning the campus wakes gently as colleagues gather over tea to review the schedule before the briefing begins. Speaking steadily with crisp consonants and natural pauses keeps every conversation clear and confident.',
    meaningEn: null,
  },
  'es-ES': {
    locale: 'es-ES',
    languageLabel: 'Spanish (Spain)',
    difficulty: 'intermediate',
    topic: null,
    title: null,
    passageId: null,
    passageSource: 'fallback',
    text: 'La luz de la mañana avanzaba con calma por el valle, iluminando las calles tranquilas antes de que comenzara el día. Cada palabra pronunciada con claridad construye un puente natural entre las ideas y quienes escuchan con atención.',
    meaningEn: null,
  },
  'fr-FR': {
    locale: 'fr-FR',
    languageLabel: 'French',
    difficulty: 'intermediate',
    topic: null,
    title: null,
    passageId: null,
    passageSource: 'fallback',
    text: 'La lumière du matin glissait doucement sur les toits de pierre avant que la ville ne s’éveille tout à fait. Chaque phrase prononcée avec justesse révèle un rythme naturel et une écoute attentive.',
    meaningEn: null,
  },
};

export interface AssessmentResultHandoff {
  locale: string;
  languageLabel: string;
  difficulty: string;
  topic: string | null;
  title: string | null;
  passageText: string;
  meaningEn: string | null;
  durationSeconds: number;
  recognizedWords: number;
  totalWords: number;
  session: SessionResponse;
  assessment: NormalizedAssessment;
  amaJob: AgentJob | null;
  feedback: FeedbackResponse | null;
  submittedAt: string;
}

function readStoredHandoff(): PracticeHandoffPayload | null {
  try {
    const raw = sessionStorage.getItem(HANDOFF_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PracticeHandoffPayload;
    if (!parsed?.generatedPassage?.text || !parsed?.locale) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function ReadingAssessmentPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { effectiveUserId, loading: authLoading } = useAuth();
  const [sessionCount, setSessionCount] = useState<number>(0);

  const routerHandoff = (
    location.state as { practiceHandoff?: PracticeHandoffPayload } | null
  )?.practiceHandoff;

  const initialContext = useMemo<ActiveReadingContext>(() => {
    const urlLocale = searchParams.get('locale');
    const urlLang = searchParams.get('lang')?.toLowerCase();
    const urlPassageId = searchParams.get('passage_id');

    const stored = routerHandoff ?? readStoredHandoff();
    const urlOverridesStored =
      Boolean(urlLocale && stored && urlLocale !== stored.locale) ||
      Boolean(urlPassageId && stored && urlPassageId !== stored.generatedPassage.passage_id);

    if (stored && !urlOverridesStored) {
      return {
        locale: stored.locale,
        languageLabel: stored.languageLabel || stored.locale,
        difficulty: stored.difficulty || 'intermediate',
        topic: stored.topic ?? null,
        title: stored.title ?? null,
        passageId: stored.generatedPassage.passage_id,
        passageSource: 'pg_generated',
        text: stored.generatedPassage.text,
        meaningEn: stored.generatedPassage.meaning_en ?? null,
      };
    }

    const mappedFromLang = urlLang ? LANG_NAME_TO_LOCALE[urlLang] : undefined;
    const resolvedLocale = urlLocale || mappedFromLang?.locale || 'en-US';
    const fallback = FALLBACK_CONTEXTS[resolvedLocale] ?? FALLBACK_CONTEXTS['en-US'];

    return {
      ...fallback,
      locale: resolvedLocale,
      languageLabel: mappedFromLang?.label ?? (resolvedLocale === 'en-US' ? 'English (US)' : resolvedLocale),
      difficulty: searchParams.get('difficulty') || fallback.difficulty,
    };
  }, [routerHandoff, searchParams]);

  const [readingContext, setReadingContext] = useState<ActiveReadingContext>(initialContext);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [resultHandoff, setResultHandoff] = useState<AssessmentResultHandoff | null>(null);

  const openMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const sessionRef = useRef<SessionResponse | null>(null);

  // Sync if router state updates
  useEffect(() => {
    setReadingContext(initialContext);
    sessionRef.current = null;
    setResultHandoff(null);
    setSubmissionError(null);
  }, [initialContext]);

  // If navigated directly without a PG handoff, try hydrating a curated passage from backend locales
  useEffect(() => {
    if (authLoading || readingContext.passageSource === 'pg_generated') return;

    let active = true;
    voxtraceApi
      .getLocales(effectiveUserId)
      .then(({ locales }) => {
        if (!active || !locales?.length) return;
        const match =
          locales.find((l) => l.locale === readingContext.locale) ?? locales[0];
        if (!match) return;
        const firstPassage = match.passages?.[0];
        setReadingContext((prev) => {
          if (prev.passageSource === 'pg_generated') return prev;
          return {
            ...prev,
            locale: match.locale,
            languageLabel: match.name,
            difficulty: firstPassage?.level || prev.difficulty,
            passageId: firstPassage?.passage_id ?? null,
            passageSource: firstPassage ? 'curated' : prev.passageSource,
            text: firstPassage?.text || prev.text,
            meaningEn: firstPassage?.meaning_en ?? null,
          };
        });
      })
      .catch(() => {
        // Backend offline; keep local fallback passage
      });

    return () => {
      active = false;
    };
  }, [readingContext.locale, readingContext.passageSource, effectiveUserId, authLoading]);

  const {
    rawTokens,
    controlState,
    recognizedIndex,
    elapsedSeconds,
    recordedAudioUrl,
    recordedBlob,
    isPlaying,
    micError,
    submissionStatus,
    setSubmissionStatus,
    clearMicError,
    startRecording,
    stopRecording,
    retryRecording,
    togglePlayback,
  } = useSpeechReadingSession(readingContext.text, readingContext.locale);

  const handleCloseMenu = (restoreFocus = true) => {
    setIsMenuOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => openMenuBtnRef.current?.focus({ preventScroll: true }));
    }
  };

  const totalWords = rawTokens.length || 1;
  const clampedCount = Math.min(recognizedIndex, totalWords);
  const progressRatio = clampedCount / totalWords;
  const currentWordIdx =
    controlState === 'recording' && recognizedIndex > 0 ? recognizedIndex - 1 : -1;

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    voxtraceApi
      .getMemory(effectiveUserId, readingContext.locale, false)
      .then((snap) => {
        if (!active) return;
        setSessionCount(snap.recent_assessments?.length ?? 0);
      })
      .catch(() => {
        // Keep fallback counter if backend unavailable
      });
    return () => {
      active = false;
    };
  }, [effectiveUserId, authLoading, readingContext.locale]);

  const sessionOrdinal = sessionCount + 1;
  const sessionLabel =
    sessionCount >= 10
      ? 'SESSION 10+'
      : `SESSION ${String(sessionOrdinal).padStart(2, '0')}`;
  const passageBadge =
    sessionCount >= 10
      ? 'PASSAGE 10+'
      : `PASSAGE ${String(sessionOrdinal).padStart(2, '0')}`;

  const sessionIndicator = [
    readingContext.languageLabel.toUpperCase(),
    readingContext.difficulty.toUpperCase(),
    readingContext.topic ? readingContext.topic.toUpperCase() : passageBadge,
  ].join(' · ');

  const difficultyDisplay =
    readingContext.difficulty.charAt(0).toUpperCase() +
    readingContext.difficulty.slice(1);

  const handleRetry = () => {
    setSubmissionError(null);
    setResultHandoff(null);
    retryRecording();
  };

  const handleSubmitRecording = async () => {
    if (isSubmitting) return;
    setSubmissionError(null);

    if (!recordedBlob) {
      setSubmissionError('No recorded audio was captured. Please record the passage first.');
      return;
    }

    setIsSubmitting(true);
    setSubmissionStatus('Converting recording to 16 kHz mono WAV...');

    try {
      const wavBlob = await convertBlobToWav16kMono(recordedBlob);

      let activeSession = sessionRef.current;
      if (
        !activeSession ||
        activeSession.locale !== readingContext.locale ||
        (readingContext.passageId &&
          activeSession.passage.passage_id !== readingContext.passageId)
      ) {
        setSubmissionStatus('Creating assessment session...');
        activeSession = await voxtraceApi.createSession(
          effectiveUserId,
          readingContext.passageSource === 'pg_generated' && readingContext.passageId
            ? {
                locale: readingContext.locale,
                level: readingContext.difficulty,
                generated_passage_id: readingContext.passageId,
              }
            : readingContext.passageId
              ? {
                  locale: readingContext.locale,
                  level: readingContext.difficulty,
                  exercise_id: readingContext.passageId,
                }
              : {
                  locale: readingContext.locale,
                  level: readingContext.difficulty,
                }
        );
        sessionRef.current = activeSession;
      }

      setSubmissionStatus('Submitting recording for speech assessment...');
      const idempotencyKey = `att-${Date.now()}`;
      const attemptRes = await voxtraceApi.uploadAttempt(
        effectiveUserId,
        activeSession.session_id,
        activeSession.passage.version,
        wavBlob,
        idempotencyKey
      );

      let amaJob: AgentJob | null = null;
      let feedback: FeedbackResponse | null = null;

      try {
        setSubmissionStatus('Updating learner memory and generating feedback...');
        const comp = await voxtraceApi.completeSession(
          effectiveUserId,
          activeSession.session_id,
          true
        );
        amaJob = comp.ama_job;
        feedback = await voxtraceApi.createFeedback(
          effectiveUserId,
          activeSession.session_id,
          'memory_backed'
        );
      } catch {
        // Preserve the completed speech assessment even if AMA/FL feedback failed
      }

      const payload: AssessmentResultHandoff = {
        locale: readingContext.locale,
        languageLabel: readingContext.languageLabel,
        difficulty: readingContext.difficulty,
        topic: readingContext.topic,
        title: readingContext.title,
        passageText: readingContext.text,
        meaningEn: readingContext.meaningEn,
        durationSeconds: elapsedSeconds,
        recognizedWords: clampedCount,
        totalWords,
        session: activeSession,
        assessment: attemptRes.assessment,
        amaJob,
        feedback,
        submittedAt: new Date().toISOString(),
      };

      try {
        sessionStorage.setItem(RESULT_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage quota errors
      }

      setResultHandoff(payload);
      navigate('/results', { state: { assessmentResult: payload } });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to submit recording. Check that the backend server is running.';
      setSubmissionError(msg);
      setSubmissionStatus(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen md:h-dvh md:overflow-hidden flex flex-col justify-between bg-light-surface text-light-on-surface font-body antialiased selection:bg-acid-lime selection:text-on-acid-lime">
        <SlideOutDrawer
          isOpen={isMenuOpen}
          onClose={handleCloseMenu}
          contextLabel="Active Session"
          contextValue={`${readingContext.languageLabel} · ${difficultyDisplay}`}
          contextDescription="Return to your reading passage or configure a new exercise in Practice Setup."
          primaryCtaLabel="Practice Setup"
          primaryCtaTo="/practice"
          secondaryCtaLabel="Sign in"
          secondaryCtaTo="/sign-in"
        />

        <PageHeader
          ref={openMenuBtnRef}
          onOpenMenu={() => setIsMenuOpen(true)}
          isMenuOpen={isMenuOpen}
          sessionIndicator={sessionIndicator}
          withBorder
        />

        <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-page-margin-mobile md:px-page-margin py-gutter-lg md:py-gutter-xl">
          <div className="w-full max-w-[820px] mx-auto flex flex-col gap-gutter-lg md:gap-gutter-xl md:max-h-full md:min-h-0">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className="shrink-0 flex flex-col gap-gutter-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <h1 className="font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance">
                  {readingContext.title || 'Read aloud.'}
                </h1>
                <Link
                  to="/practice"
                  className="font-mono text-mono-sm uppercase text-light-on-surface-variant hover:text-forest-green transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
                >
                  Change Passage
                </Link>
              </div>
              <p className="font-body text-body-md md:text-body-lg text-light-on-surface-variant text-pretty max-w-prose">
                Read the passage naturally and clearly. VoxTrace will analyze your speech as you speak.
              </p>
            </motion.div>

            <motion.section
              aria-label="Reading passage"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.46, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
              className="md:min-h-0 md:flex-1 md:overflow-y-auto border-t border-b border-light-outline-variant py-gutter-lg md:py-gutter-xl pr-gutter-xs"
            >
              <p
                id="reading-passage"
                className="font-headline text-headline-md text-light-on-surface text-pretty"
              >
                {rawTokens.map((token, idx) => {
                  let wordState: 'active' | 'spoken' | 'neutral' = 'neutral';
                  if (idx === currentWordIdx) {
                    wordState = 'active';
                  } else if (idx < recognizedIndex) {
                    wordState = 'spoken';
                  }
                  return (
                    <Fragment key={`${idx}-${token}`}>
                      <span
                        className="passage-word"
                        data-word-index={idx}
                        data-word-state={wordState}
                      >
                        {token}
                      </span>
                      {idx < rawTokens.length - 1 ? ' ' : ''}
                    </Fragment>
                  );
                })}
              </p>

              {readingContext.meaningEn &&
                readingContext.meaningEn !== readingContext.text && (
                  <p className="mt-gutter-md font-body text-body-md text-light-on-surface-variant text-pretty">
                    {readingContext.meaningEn}
                  </p>
                )}
            </motion.section>

            {(micError || submissionError) && (
              <div
                id="mic-error"
                role="alert"
                className="shrink-0 flex items-center justify-between gap-gutter-md border border-light-error bg-light-error-container/40 text-light-on-error-container px-gutter-md py-gutter-sm rounded-sm"
              >
                <span id="mic-error-text" className="font-body text-body-md">
                  {submissionError || micError}
                </span>
                <button
                  id="dismiss-error-btn"
                  type="button"
                  onClick={() => {
                    clearMicError();
                    setSubmissionError(null);
                  }}
                  className="font-mono text-mono-sm uppercase underline underline-offset-4 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-error"
                >
                  Dismiss
                </button>
              </div>
            )}

            <section aria-label="Recording controls" className="shrink-0 flex flex-col gap-gutter-md">
              <AnimatePresence mode="wait">
                {controlState === 'idle' && (
                  <motion.div
                    key="controls-idle"
                    id="controls-idle"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                  >
                    <div className="flex items-center gap-gutter-md">
                      <motion.button
                        id="start-recording-btn"
                        type="button"
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.985 }}
                        onClick={() => void startRecording()}
                        className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-acid-lime text-on-acid-lime px-gutter-xl py-gutter-sm md:py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-forest-green hover:text-on-forest-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface"
                      >
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                          mic
                        </span>
                        <span>Start Recording</span>
                      </motion.button>
                    </div>

                    <div className="flex items-center gap-gutter-md">
                      <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                        Ready to record
                      </span>
                    </div>
                  </motion.div>
                )}

                {controlState === 'recording' && (
                  <motion.div
                    key="controls-recording"
                    id="controls-recording"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                  >
                    <div className="flex flex-wrap items-center gap-gutter-lg">
                      <motion.button
                        id="stop-recording-btn"
                        type="button"
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.985 }}
                        onClick={stopRecording}
                        className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-forest-green text-on-forest-green px-gutter-xl py-gutter-sm md:py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface"
                      >
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                          stop
                        </span>
                        <span>Stop Recording</span>
                      </motion.button>

                      <div className="flex items-center gap-gutter-sm">
                        <span
                          className="rec-dot-pulse inline-block w-2.5 h-2.5 rounded-full bg-acid-lime border border-forest-green"
                          aria-hidden="true"
                        />
                        <span className="font-mono text-mono-md uppercase tracking-wider text-forest-green">
                          RECORDING
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-gutter-md">
                      <span
                        id="recording-timer"
                        className="font-mono text-mono-md text-light-on-surface tabular-nums"
                      >
                        {formatDuration(elapsedSeconds)}
                      </span>
                    </div>
                  </motion.div>
                )}

                {controlState === 'review' && (
                  <motion.div
                    key="controls-review"
                    id="controls-review"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                  >
                    <div className="flex flex-wrap items-center gap-gutter-md">
                      <motion.button
                        id="submit-recording-btn"
                        type="button"
                        disabled={isSubmitting}
                        whileHover={isSubmitting ? undefined : { scale: 1.01 }}
                        whileTap={isSubmitting ? undefined : { scale: 0.985 }}
                        onClick={() => void handleSubmitRecording()}
                        className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-acid-lime text-on-acid-lime px-gutter-xl py-gutter-sm md:py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-forest-green hover:text-on-forest-green disabled:opacity-70 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface"
                      >
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                          check
                        </span>
                        <span>{isSubmitting ? 'Submitting...' : 'Submit Recording'}</span>
                      </motion.button>

                      {recordedAudioUrl && (
                        <motion.button
                          id="play-recording-btn"
                          type="button"
                          whileHover={{ scale: 1.01 }}
                          whileTap={{ scale: 0.985 }}
                          onClick={togglePlayback}
                          className="inline-flex items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant bg-transparent text-light-on-surface px-gutter-lg py-gutter-sm md:py-gutter-md font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
                        >
                          <span
                            id="play-icon"
                            className="material-symbols-outlined text-title-lg"
                            aria-hidden="true"
                          >
                            {isPlaying ? 'pause' : 'play_arrow'}
                          </span>
                          <span id="play-label">{isPlaying ? 'Pause' : 'Listen'}</span>
                        </motion.button>
                      )}

                      <motion.button
                        id="retry-recording-btn"
                        type="button"
                        disabled={isSubmitting}
                        whileHover={isSubmitting ? undefined : { scale: 1.01 }}
                        whileTap={isSubmitting ? undefined : { scale: 0.985 }}
                        onClick={handleRetry}
                        className="inline-flex items-center justify-center gap-gutter-xs rounded-full border border-light-outline-variant bg-transparent text-light-on-surface-variant px-gutter-lg py-gutter-sm md:py-gutter-md font-label text-label-lg transition-colors duration-state-change hover:text-light-on-surface hover:bg-light-surface-container disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
                      >
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                          refresh
                        </span>
                        <span>Record Again</span>
                      </motion.button>
                    </div>

                    <div className="flex items-center gap-gutter-md">
                      <span
                        id="review-duration"
                        className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums"
                      >
                        RECORDED · {formatDuration(elapsedSeconds)}
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {submissionStatus && (
                <div
                  id="submission-status"
                  role="status"
                  aria-live="polite"
                  className="flex flex-wrap items-center justify-between gap-gutter-md font-body text-body-md text-forest-green bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-gutter-sm rounded-sm"
                >
                  <span>{submissionStatus}</span>
                  {resultHandoff && (
                    <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                      SESSION {resultHandoff.session.session_id.slice(0, 12)} · SAVED FOR RESULTS
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-gutter-xs pt-gutter-xs">
                <div className="w-full h-px bg-light-outline-variant overflow-hidden">
                  <div
                    id="session-progress-bar"
                    className="h-full bg-forest-green transition-transform duration-300 ease-out origin-left"
                    style={{ transform: `scaleX(${progressRatio.toFixed(4)})` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-gutter-md">
                  <span
                    id="word-progress-label"
                    className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums"
                  >
                    {clampedCount} / {totalWords} WORDS RECOGNIZED
                  </span>
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums">
                    {sessionLabel}
                  </span>
                </div>
              </div>
            </section>
          </div>
        </main>

        <footer className="shrink-0 w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-sm md:py-gutter-md flex items-center justify-between border-t border-light-outline-variant/60">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            VOXTRACE · ACOUSTIC READING ASSESSMENT
          </span>
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            © 2026 VOXTRACE
          </span>
        </footer>
      </div>
    </MotionConfig>
  );
}
