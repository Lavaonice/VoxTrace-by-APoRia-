import { Fragment, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { SlideOutDrawer } from '../components/layout/SlideOutDrawer';
import { formatDuration, useSpeechReadingSession } from '../hooks/useSpeechReadingSession';

interface PassageConfig {
  label: string;
  overlayLabel: string;
  bcp47: string;
  text: string;
}

const PASSAGES: Record<string, PassageConfig> = {
  english: {
    label: 'ENGLISH · INTERMEDIATE · PASSAGE 01',
    overlayLabel: 'English · Intermediate',
    bcp47: 'en-US',
    text: 'The morning light moved steadily across the valley, warming the stone walls before the first travelers arrived at the station. Every conversation carries subtle rhythm, clear pauses, and deliberate emphasis that help listeners follow complex ideas without effort.',
  },
  spanish: {
    label: 'SPANISH · INTERMEDIATE · PASSAGE 01',
    overlayLabel: 'Spanish · Intermediate',
    bcp47: 'es-ES',
    text: 'La luz de la mañana avanzaba con calma por el valle, iluminando las calles tranquilas antes de que comenzara el día. Cada palabra pronunciada con claridad construye un puente natural entre las ideas y quienes escuchan con atención.',
  },
  french: {
    label: 'FRENCH · INTERMEDIATE · PASSAGE 01',
    overlayLabel: 'French · Intermediate',
    bcp47: 'fr-FR',
    text: 'La lumière du matin glissait doucement sur les toits de pierre avant que la ville ne s’éveille tout à fait. Chaque phrase prononcée avec justesse révèle un rythme naturel et une écoute attentive.',
  },
};

export function AssessmentPage() {
  const [searchParams] = useSearchParams();
  const requestedLang = (searchParams.get('lang') || 'english').toLowerCase();
  const activePassage = PASSAGES[requestedLang] || PASSAGES.english;

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const openMenuBtnRef = useRef<HTMLButtonElement | null>(null);

  const {
    rawTokens,
    controlState,
    recognizedIndex,
    elapsedSeconds,
    recordedAudioUrl,
    isPlaying,
    micError,
    submissionStatus,
    clearMicError,
    startRecording,
    stopRecording,
    retryRecording,
    togglePlayback,
    submitRecording,
  } = useSpeechReadingSession(activePassage.text, activePassage.bcp47);

  const handleCloseMenu = (restoreFocus = true) => {
    setIsMenuOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => openMenuBtnRef.current?.focus({ preventScroll: true }));
    }
  };

  const totalWords = rawTokens.length || 1;
  const clampedCount = Math.min(recognizedIndex, totalWords);
  const progressRatio = clampedCount / totalWords;
  const currentWordIdx = controlState === 'recording' && recognizedIndex > 0 ? recognizedIndex - 1 : -1;

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased selection:bg-acid-lime selection:text-on-acid-lime min-h-screen flex flex-col justify-between">
      <SlideOutDrawer
        isOpen={isMenuOpen}
        onClose={handleCloseMenu}
        contextLabel="Active Session"
        contextValue={activePassage.overlayLabel}
        contextDescription="Return to your reading passage or sign in to save your acoustic assessment and learner memory across sessions."
        primaryCtaLabel="Sign in"
        primaryCtaTo="/sign-in"
        secondaryCtaLabel="Create account"
        secondaryCtaTo="/register"
      />

      <PageHeader
        ref={openMenuBtnRef}
        onOpenMenu={() => setIsMenuOpen(true)}
        isMenuOpen={isMenuOpen}
        sessionIndicator={activePassage.label}
        withBorder
      />

      <main className="flex-1 flex flex-col items-center justify-center px-page-margin-mobile md:px-page-margin py-section-sm md:py-section-md">
        <div className="w-full max-w-[780px] mx-auto flex flex-col gap-gutter-2xl">
          <div className="flex flex-col gap-gutter-sm">
            <h1 className="font-display text-display-lg-mobile md:text-display-lg text-forest-green text-balance">
              Read aloud.
            </h1>
            <p className="font-body text-body-lg text-light-on-surface-variant text-pretty max-w-prose">
              Read the passage naturally and clearly. VoxTrace will analyze your speech as you speak.
            </p>
          </div>

          <section
            aria-label="Reading passage"
            className="border-t border-b border-light-outline-variant py-gutter-2xl md:py-section-sm"
          >
            <p id="reading-passage" className="font-headline text-headline-md text-light-on-surface text-pretty">
              {rawTokens.map((token, idx) => {
                let wordState: 'active' | 'spoken' | 'neutral' = 'neutral';
                if (idx === currentWordIdx) {
                  wordState = 'active';
                } else if (idx < recognizedIndex) {
                  wordState = 'spoken';
                }
                return (
                  <Fragment key={`${idx}-${token}`}>
                    <span className="passage-word" data-word-index={idx} data-word-state={wordState}>
                      {token}
                    </span>
                    {idx < rawTokens.length - 1 ? ' ' : ''}
                  </Fragment>
                );
              })}
            </p>
          </section>

          <div
            id="mic-error"
            role="alert"
            hidden={!micError}
            className="flex items-center justify-between gap-gutter-md border border-light-error bg-light-error-container/40 text-light-on-error-container px-gutter-lg py-gutter-md rounded-sm"
          >
            <span id="mic-error-text" className="font-body text-body-md">
              {micError}
            </span>
            <button
              id="dismiss-error-btn"
              type="button"
              onClick={clearMicError}
              className="font-mono text-mono-sm uppercase underline underline-offset-4 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-error"
            >
              Dismiss
            </button>
          </div>

          <section aria-label="Recording controls" className="flex flex-col gap-gutter-lg">
            {/* State 1: Idle */}
            <div
              id="controls-idle"
              hidden={controlState !== 'idle'}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-lg"
            >
              <div className="flex items-center gap-gutter-md">
                <button
                  id="start-recording-btn"
                  type="button"
                  onClick={() => void startRecording()}
                  className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-acid-lime text-on-acid-lime px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-forest-green hover:text-on-forest-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    mic
                  </span>
                  <span>Start Recording</span>
                </button>
              </div>

              <div className="flex items-center gap-gutter-md">
                <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                  Ready to record
                </span>
              </div>
            </div>

            {/* State 2: Active Recording */}
            <div
              id="controls-recording"
              hidden={controlState !== 'recording'}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-lg"
            >
              <div className="flex flex-wrap items-center gap-gutter-lg">
                <button
                  id="stop-recording-btn"
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-forest-green text-on-forest-green px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    stop
                  </span>
                  <span>Stop Recording</span>
                </button>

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
                <span id="recording-timer" className="font-mono text-mono-md text-light-on-surface tabular-nums">
                  {formatDuration(elapsedSeconds)}
                </span>
              </div>
            </div>

            {/* State 3: Completed / Review & Submit */}
            <div
              id="controls-review"
              hidden={controlState !== 'review'}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-lg"
            >
              <div className="flex flex-wrap items-center gap-gutter-md">
                <button
                  id="submit-recording-btn"
                  type="button"
                  onClick={submitRecording}
                  className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-acid-lime text-on-acid-lime px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-forest-green hover:text-on-forest-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    check
                  </span>
                  <span>Submit Recording</span>
                </button>

                <button
                  id="play-recording-btn"
                  type="button"
                  hidden={!recordedAudioUrl}
                  onClick={togglePlayback}
                  className="inline-flex items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant bg-transparent text-light-on-surface px-gutter-lg py-gutter-md font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
                >
                  <span id="play-icon" className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    {isPlaying ? 'pause' : 'play_arrow'}
                  </span>
                  <span id="play-label">{isPlaying ? 'Pause' : 'Listen'}</span>
                </button>

                <button
                  id="retry-recording-btn"
                  type="button"
                  onClick={retryRecording}
                  className="inline-flex items-center justify-center gap-gutter-xs rounded-full border border-light-outline-variant bg-transparent text-light-on-surface-variant px-gutter-lg py-gutter-md font-label text-label-lg transition-colors duration-state-change hover:text-light-on-surface hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    refresh
                  </span>
                  <span>Record Again</span>
                </button>
              </div>

              <div className="flex items-center gap-gutter-md">
                <span
                  id="review-duration"
                  className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums"
                >
                  RECORDED · {formatDuration(elapsedSeconds)}
                </span>
              </div>
            </div>

            <p
              id="submission-status"
              role="status"
              aria-live="polite"
              hidden={!submissionStatus}
              className="font-body text-body-md text-forest-green bg-light-surface-container-low border border-light-outline-variant px-gutter-lg py-gutter-md rounded-sm"
            >
              {submissionStatus}
            </p>

            <div className="flex flex-col gap-gutter-xs pt-gutter-sm">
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
                <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                  SESSION 01 OF 03
                </span>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-lg flex items-center justify-between border-t border-light-outline-variant/60">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
          VOXTRACE · ACOUSTIC READING ASSESSMENT
        </span>
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">© 2026 VOXTRACE</span>
      </footer>
    </div>
  );
}
