import { useEffect, useRef, useState } from 'react';
import {
  animate,
  MotionConfig,
  motion,
  useMotionValue,
  useReducedMotion,
} from 'motion/react';
import { Link, useNavigate } from 'react-router-dom';
import { SlideOutDrawer } from '../components/layout/SlideOutDrawer';
import { ProgressTrendChart } from '../components/progress/ProgressTrendChart';
import { useAuth } from '../context/AuthContext';
import {
  getIllustrativeSampleProgressData,
  loadProgressData,
  TIMEFRAME_LABELS,
  type ProgressDashboardData,
  type ProgressMetric,
  type ProgressSessionItem,
  type ProgressTimeframe,
} from '../services/progressService';

function AnimatedStatValue({
  value,
  highlight = false,
}: {
  value: number | null;
  highlight?: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const target = value === null ? 0 : Math.round(value);
  const mv = useMotionValue(prefersReducedMotion ? target : 0);
  const [display, setDisplay] = useState(prefersReducedMotion ? target : 0);

  useEffect(() => {
    if (value === null) {
      mv.set(0);
      setDisplay(0);
      return;
    }
    if (prefersReducedMotion) {
      mv.set(target);
      setDisplay(target);
      return;
    }
    mv.set(0);
    setDisplay(0);
    const unsub = mv.on('change', (v) => setDisplay(Math.round(v)));
    const ctrl = animate(mv, target, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onComplete: () => setDisplay(target),
    });
    return () => {
      unsub();
      ctrl.stop();
    };
  }, [value, target, prefersReducedMotion, mv]);

  return (
    <span
      className={`font-display text-headline-lg-mobile md:text-headline-lg tabular-nums ${
        highlight ? 'text-forest-green' : 'text-light-on-surface'
      }`}
    >
      {value === null ? '--' : `${display}%`}
    </span>
  );
}

export function ProgressPage() {
  const navigate = useNavigate();
  const { effectiveUserId, loading: authLoading } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const openMenuBtnRef = useRef<HTMLButtonElement | null>(null);

  const [data, setData] = useState<ProgressDashboardData | null>(null);
  const [selectedLocale, setSelectedLocale] = useState<string>('all');
  const [timeframe, setTimeframe] = useState<ProgressTimeframe>('15d');
  const [showSamplePreview, setShowSamplePreview] = useState(false);
  const [metric, setMetric] = useState<ProgressMetric>('pronunciation');
  const [selectedWeakIdx, setSelectedWeakIdx] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    loadProgressData(effectiveUserId, selectedLocale, timeframe).then((loaded) => {
      if (!active) return;
      setData(loaded);
      setSelectedWeakIdx(0);
    });
    return () => {
      active = false;
    };
  }, [effectiveUserId, authLoading, selectedLocale, timeframe]);

  const practicedLocales = data?.practicedLocales ?? [];

  const activeData = showSamplePreview ? getIllustrativeSampleProgressData() : data;
  const weakWords = activeData?.weakWords ?? [];
  const selectedWeakWord = weakWords[selectedWeakIdx] ?? null;

  const handleCloseMenu = (restoreFocus = true) => {
    setIsMenuOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => openMenuBtnRef.current?.focus({ preventScroll: true }));
    }
  };

  const handleOpenSession = (session: ProgressSessionItem) => {
    if (!session.fullResult) return;
    try {
      sessionStorage.setItem('voxtrace_assessment_result', JSON.stringify(session.fullResult));
    } catch {
      // ignore
    }
    navigate('/results', { state: { assessmentResult: session.fullResult } });
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col justify-between bg-light-surface text-light-on-surface font-body antialiased selection:bg-acid-lime selection:text-on-acid-lime">
        <SlideOutDrawer
          isOpen={isMenuOpen}
          onClose={handleCloseMenu}
          contextLabel="Progress Window"
          contextValue={
            activeData?.source === 'sample_preview'
              ? 'Last 15 Days · Sample'
              : `Last 15 Days · ${activeData?.overview.session_count ?? 0} Sessions`
          }
          contextDescription="Track pronunciation clarity over time, revisit recent practice passages, and focus on recurring sound patterns."
          primaryCtaLabel="Start Practice"
          primaryCtaTo="/practice"
          secondaryCtaLabel="AI Coach"
          secondaryCtaTo="/ai-coach"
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
              {activeData?.source === 'sample_preview'
                ? 'SAMPLE PREVIEW · LAST 15 DAYS'
                : 'PROGRESS · LAST 15 DAYS'}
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

        <main className="flex-1 w-full max-w-[1160px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-2xl md:py-section-sm flex flex-col gap-gutter-2xl md:gap-section-sm">
          {/* 1. HERO & COMPACT SCORE OVERVIEW (Pronunciation, Accuracy, Completeness ONLY) */}
          <motion.section
            aria-labelledby="progress-heading"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-gutter-xl pb-gutter-2xl border-b border-light-outline-variant"
          >
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-xl">
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant inline-flex items-center gap-gutter-xs">
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green"
                    aria-hidden="true"
                  />
                  <span>
                    VOXTRACE / PROGRESS
                    {activeData?.source === 'sample_preview' ? ' · ILLUSTRATIVE SAMPLE DATA' : ''}
                  </span>
                </span>
                <h1
                  id="progress-heading"
                  className="font-display text-display-lg-mobile md:text-display-lg text-forest-green text-balance"
                >
                  Your progress, in perspective.
                </h1>
                <div className="flex flex-wrap items-center gap-gutter-md">
                  <p className="font-body text-body-lg text-light-on-surface-variant">
                    Your speaking journey · {TIMEFRAME_LABELS[timeframe].long}
                  </p>
                  {!showSamplePreview && practicedLocales.length > 0 && (
                    <label className="inline-flex items-center gap-gutter-xs">
                      <span className="sr-only">Filter progress by language</span>
                      <select
                        id="progress-language-filter"
                        value={selectedLocale}
                        onChange={(e) => setSelectedLocale(e.target.value)}
                        className="rounded-full border border-light-outline-variant bg-light-surface px-gutter-md py-1.5 font-mono text-mono-sm uppercase text-light-on-surface focus:border-forest-green focus:ring-0 cursor-pointer"
                      >
                        <option value="all">All Languages</option>
                        {practicedLocales.map((loc) => (
                          <option key={loc.locale} value={loc.locale}>
                            {loc.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-gutter-sm md:gap-gutter-2xl border-t lg:border-t-0 pt-gutter-lg lg:pt-0 border-light-outline-variant">
                <div className="flex flex-col gap-gutter-xs pr-gutter-sm md:pr-gutter-xl border-r border-light-outline-variant">
                  <AnimatedStatValue
                    value={activeData?.overview.avg_pronunciation ?? null}
                    highlight
                  />
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    Pronunciation
                  </span>
                </div>

                <div className="flex flex-col gap-gutter-xs pr-gutter-sm md:pr-gutter-xl border-r border-light-outline-variant">
                  <AnimatedStatValue value={activeData?.overview.avg_accuracy ?? null} />
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    Accuracy
                  </span>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <AnimatedStatValue value={activeData?.overview.avg_completeness ?? null} />
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    Completeness
                  </span>
                </div>
              </div>
            </div>

            {!showSamplePreview && (activeData?.scoreMethod === 'voxtrace_derived' || activeData?.hasMixedScoreMethods) && (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {activeData?.scoreMethod === 'voxtrace_derived'
                  ? 'Scores and trends use VoxTrace whole-recording estimates; completeness is transcript reference coverage.'
                  : 'Scores and trends use native Azure utterance scores.'}
                {activeData?.hasMixedScoreMethods && ' Earlier results using a different scoring method remain in session history but are excluded from these averages and trends.'}
              </p>
            )}

            {activeData?.source === 'empty' && (
              <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low px-gutter-lg py-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm uppercase text-forest-green">
                    NO RECORDED SESSIONS YET
                  </span>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Complete a reading assessment to populate real 15-day trends, weak words, and memory insights — or inspect the labeled sample preview.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-md shrink-0">
                  <Link
                    to="/practice"
                    className="inline-flex items-center justify-center rounded-full bg-forest-green text-on-forest-green px-gutter-lg py-gutter-sm font-label text-label-lg hover:bg-light-primary transition-colors"
                  >
                    Start Practice
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWeakIdx(0);
                      setShowSamplePreview(true);
                    }}
                    className="inline-flex items-center justify-center rounded-full border border-light-outline-variant px-gutter-lg py-gutter-sm font-label text-label-lg text-light-on-surface hover:bg-light-surface-container transition-colors"
                  >
                    Preview Sample Data
                  </button>
                </div>
              </div>
            )}

            {activeData?.source === 'sample_preview' && (
              <div className="rounded-lg border border-forest-green/30 bg-acid-lime/15 px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-md">
                <span className="font-mono text-mono-sm uppercase text-forest-green">
                  SHOWING ILLUSTRATIVE SAMPLE DATA — NOT REAL ASSESSMENT HISTORY
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWeakIdx(0);
                    setShowSamplePreview(false);
                  }}
                  className="font-mono text-mono-sm uppercase underline underline-offset-4 text-forest-green hover:opacity-80"
                >
                  Exit Sample Preview
                </button>
              </div>
            )}
          </motion.section>

          {/* 2. 15-DAY TREND CHART */}
          <motion.section
            aria-labelledby="journey-heading"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="pb-gutter-2xl border-b border-light-outline-variant"
          >
            <ProgressTrendChart
              points={activeData?.trendPoints ?? []}
              metric={metric}
              onMetricChange={setMetric}
              timeframe={timeframe}
              onTimeframeChange={showSamplePreview ? undefined : setTimeframe}
              windowStartLabel={activeData?.windowStartLabel ?? ''}
              windowEndLabel={activeData?.windowEndLabel ?? ''}
            />
          </motion.section>

          {/* 3. RECENT SESSIONS (5 MOST RECENT) */}
          <motion.section
            aria-labelledby="sessions-heading"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-gutter-lg pb-gutter-2xl border-b border-light-outline-variant"
          >
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <h2
                id="sessions-heading"
                className="font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance"
              >
                Recent sessions
              </h2>
              <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums">
                5 MOST RECENT · CLICK AVAILABLE SESSIONS TO INSPECT
              </span>
            </div>

            {activeData && activeData.recentSessions.length > 0 ? (
              <ul id="recent-sessions-list" className="flex flex-col border-t border-light-outline-variant">
                {activeData.recentSessions.map((session) => {
                  const isClickable = Boolean(session.fullResult);
                  const rowContent = (
                    <div className="grid grid-cols-1 md:grid-cols-12 items-baseline md:items-center gap-gutter-sm md:gap-gutter-md py-gutter-md px-gutter-sm -mx-gutter-sm rounded-sm transition-colors duration-state-change group-hover:bg-light-surface-container-low">
                      <span className="md:col-span-5 font-title text-title-lg text-light-on-surface group-hover:text-forest-green transition-colors duration-state-change truncate">
                        {session.title}
                      </span>
                      <span className="md:col-span-2 font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums">
                        {session.date_label}
                      </span>
                      <span className="md:col-span-2 font-mono text-mono-sm uppercase text-light-on-surface-variant truncate">
                        {session.language_label}
                      </span>
                      <span className="md:col-span-3 md:text-right font-mono text-mono-sm text-light-on-surface-variant tabular-nums flex md:justify-end items-baseline gap-gutter-md">
                        <span>
                          ACC {session.accuracy !== null ? `${session.accuracy}%` : '--'}
                        </span>
                        <span>
                          CMP {session.completeness !== null ? `${session.completeness}%` : '--'}
                        </span>
                        <span className="font-title text-title-lg text-forest-green">
                          {session.pronunciation !== null ? `${session.pronunciation}%` : '--'}
                        </span>
                      </span>
                    </div>
                  );

                  return (
                    <li key={session.id} className="border-b border-light-outline-variant">
                      {isClickable ? (
                        <button
                          type="button"
                          onClick={() => handleOpenSession(session)}
                          className="group w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
                        >
                          {rowContent}
                        </button>
                      ) : (
                        <div className="group opacity-90">{rowContent}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="font-body text-body-md text-light-on-surface-variant">
                No completed sessions recorded yet.
              </p>
            )}
          </motion.section>

          {/* 4 & 5. WORDS TO WORK ON + RECURRING PATTERNS */}
          <motion.section
            aria-label="Pronunciation patterns and difficult words"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-2xl"
          >
            {/* Weak Words */}
            <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance">
                  Words to work on
                </h2>
                <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                  SELECT OR HOVER A WORD FOR DETAILS
                </span>
              </div>

              {weakWords.length > 0 ? (
                <>
                  <div id="weak-words-list" className="flex flex-wrap items-center gap-gutter-sm">
                    {weakWords.map((item, idx) => {
                      const isSelected = idx === selectedWeakIdx;
                      return (
                        <button
                          key={item.word}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setSelectedWeakIdx(idx)}
                          onMouseEnter={() => setSelectedWeakIdx(idx)}
                          onFocus={() => setSelectedWeakIdx(idx)}
                          className={`weak-word-btn inline-flex items-baseline gap-gutter-sm rounded-full border px-gutter-md py-gutter-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
                            isSelected
                              ? 'border-forest-green bg-light-surface-container-lowest text-forest-green'
                              : 'border-light-outline-variant bg-transparent text-light-on-surface hover:border-forest-green/60'
                          }`}
                        >
                          <span className="font-label text-label-lg">{item.word}</span>
                          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                            {item.occurrences}{' '}
                            {item.occurrences === 1 ? 'occurrence' : 'occurrences'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {selectedWeakWord && (
                    <div
                      id="weak-word-detail"
                      aria-live="polite"
                      className="flex flex-col gap-gutter-xs border-l-2 border-acid-lime pl-gutter-md py-gutter-xs"
                    >
                      <div className="flex flex-wrap items-baseline gap-gutter-md">
                        <span
                          id="weak-word-title"
                          className="font-title text-title-lg text-forest-green"
                        >
                          {selectedWeakWord.word}
                        </span>
                        <span
                          id="weak-word-count"
                          className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums"
                        >
                          {selectedWeakWord.occurrences}{' '}
                          {selectedWeakWord.occurrences === 1 ? 'OCCURRENCE' : 'OCCURRENCES'}
                        </span>
                      </div>
                      <p
                        id="weak-word-issue"
                        className="font-body text-body-md text-light-on-surface-variant text-balance"
                      >
                        {selectedWeakWord.detail_note}
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <p className="font-body text-body-md text-light-on-surface-variant">
                  No low-scoring or mispronounced words have been flagged in your completed assessments yet.
                </p>
              )}
            </div>

            {/* Recurring Patterns */}
            <div className="lg:col-span-5 flex flex-col gap-gutter-md border-t lg:border-t-0 lg:border-l border-light-outline-variant pt-gutter-lg lg:pt-0 lg:pl-gutter-2xl">
              <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant inline-flex items-center gap-gutter-xs">
                <span
                  className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green"
                  aria-hidden="true"
                />
                <span>RECURRING PATTERNS</span>
              </span>

              {activeData && activeData.recurringPatterns.length > 0 ? (
                <div className="flex flex-col gap-gutter-lg">
                  {activeData.recurringPatterns.map((pattern) => (
                    <div key={pattern.id} className="flex flex-col gap-gutter-xs">
                      <h2 className="font-headline text-headline-sm text-forest-green text-balance">
                        {pattern.headline}
                      </h2>
                      <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                        {pattern.detail}
                      </p>
                      {pattern.limitation && (
                        <p className="font-mono text-mono-sm text-light-on-surface-variant">
                          {pattern.limitation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-headline text-headline-sm text-forest-green text-balance">
                    Not enough comparable evidence yet.
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                    Recurring pronunciation patterns appear once multiple reading sessions are assessed and consolidated by the Assessment Memory Agent.
                  </p>
                </div>
              )}
            </div>
          </motion.section>
        </main>

        <footer className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md border-t border-light-outline-variant/60">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            VOXTRACE · PROGRESS
          </span>
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            © 2026 VOXTRACE
          </span>
        </footer>
      </div>
    </MotionConfig>
  );
}
