import { useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig, motion, useReducedMotion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { SlideOutDrawer } from '../components/layout/SlideOutDrawer';
import { ContinueLearning } from '../components/dashboard/ContinueLearning';
import { DashboardGreetingSelectors } from '../components/dashboard/DashboardGreetingSelectors';
import { DashboardHeader } from '../components/dashboard/DashboardHeader';
import { DashboardHero } from '../components/dashboard/DashboardHero';
import { FirstTimeDashboard } from '../components/dashboard/FirstTimeDashboard';
import { LearningOverview } from '../components/dashboard/LearningOverview';
import { RecentActivity } from '../components/dashboard/RecentActivity';
import { SuggestedPractice } from '../components/dashboard/SuggestedPractice';
import type { LanguageOption } from '../components/practice/LanguageDropdown';
import { useAuth } from '../context/AuthContext';
import { voxtraceApi } from '../services/api';
import {
  loadProgressData,
  type ProgressDashboardData,
  type ProgressSessionItem,
} from '../services/progressService';
import {
  FALLBACK_SUPPORTED_LOCALES,
  formatDifficultyLabel,
  loadPracticePreferences,
  savePracticePreferences,
  type DifficultyLevel,
} from '../services/userPreferences';

export function DashboardPage() {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const { effectiveUserId, displayName, isAuthenticated, loading: authLoading } = useAuth();

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const openMenuBtnRef = useRef<HTMLButtonElement | null>(null);

  const initialPrefs = useMemo(() => loadPracticePreferences(), []);
  const [localeOptions, setLocaleOptions] = useState<LanguageOption[]>(
    FALLBACK_SUPPORTED_LOCALES
  );
  const [selectedLocale, setSelectedLocale] = useState<string>(initialPrefs.locale);
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyLevel>(
    initialPrefs.difficulty
  );

  const [isLangOpen, setIsLangOpen] = useState(false);
  const [isLevelOpen, setIsLevelOpen] = useState(false);

  const [progressData, setProgressData] = useState<ProgressDashboardData | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [devModeOverride, setDevModeOverride] = useState<
    'auto' | 'returning' | 'first-time'
  >('auto');

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    setIsLoadingData(true);

    voxtraceApi
      .getLocales(effectiveUserId)
      .then((res) => {
        if (!active || !res.locales?.length) return;
        setLocaleOptions(
          res.locales.map((l) => ({
            locale: l.locale,
            label: l.name,
            experimental: l.experimental,
          }))
        );
      })
      .catch(() => {
        // Keep FALLBACK_SUPPORTED_LOCALES when backend is offline
      });

    loadProgressData(effectiveUserId)
      .then((loaded) => {
        if (!active) return;
        setProgressData(loaded);
      })
      .finally(() => {
        if (active) setIsLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, [effectiveUserId, authLoading]);

  const handleSelectLocale = (nextLocale: string) => {
    setSelectedLocale(nextLocale);
    savePracticePreferences({ locale: nextLocale, difficulty: selectedDifficulty });
  };

  const handleSelectDifficulty = (nextDifficulty: DifficultyLevel) => {
    setSelectedDifficulty(nextDifficulty);
    savePracticePreferences({ locale: selectedLocale, difficulty: nextDifficulty });
  };

  const handleCloseMenu = (restoreFocus = true) => {
    setIsMenuOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => openMenuBtnRef.current?.focus({ preventScroll: true }));
    }
  };

  const handleHeroChooseLanguage = () => {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
    setIsLevelOpen(false);
    setIsLangOpen(true);
  };

  const handleOpenSessionResult = (session: ProgressSessionItem) => {
    if (!session.fullResult) return;
    try {
      sessionStorage.setItem(
        'voxtrace_assessment_result',
        JSON.stringify(session.fullResult)
      );
    } catch {
      // ignore
    }
    navigate('/results', { state: { assessmentResult: session.fullResult } });
  };

  const selectedLanguageLabel =
    localeOptions.find((l) => l.locale === selectedLocale)?.label ?? selectedLocale;

  const hasRealHistory = Boolean(
    progressData &&
      progressData.source === 'real' &&
      progressData.recentSessions.length > 0
  );

  const isFirstTimeView =
    devModeOverride === 'first-time'
      ? true
      : devModeOverride === 'returning'
        ? false
        : !isLoadingData && !hasRealHistory;

  const latestSession = progressData?.recentSessions[0] ?? null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col justify-between bg-light-surface text-light-on-surface font-body antialiased selection:bg-acid-lime selection:text-on-acid-lime">
        <SlideOutDrawer
          isOpen={isMenuOpen}
          onClose={handleCloseMenu}
          contextLabel={isAuthenticated ? 'Signed In As' : 'Demo Workspace'}
          contextValue={`${displayName} · ${selectedLanguageLabel} (${formatDifficultyLabel(selectedDifficulty)})`}
          contextDescription="Your quiet workspace for daily speaking practice, acoustic assessment, and steady pronunciation growth."
        />

        <DashboardHeader
          ref={openMenuBtnRef}
          onOpenMenu={() => setIsMenuOpen(true)}
          isMenuOpen={isMenuOpen}
          devModeOverride={devModeOverride}
          onDevModeChange={setDevModeOverride}
          isFirstTimeView={isFirstTimeView}
        />

        {isFirstTimeView ? (
          <FirstTimeDashboard
            localeOptions={localeOptions}
            selectedLocale={selectedLocale}
            onSelectLocale={handleSelectLocale}
          />
        ) : (
          <main
            id="returning-dashboard"
            className="flex-1 w-full max-w-[1200px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-xl md:py-gutter-2xl flex flex-col gap-gutter-2xl md:gap-section-sm"
          >
            <DashboardGreetingSelectors
              userName={displayName}
              localeOptions={localeOptions}
              selectedLocale={selectedLocale}
              selectedDifficulty={selectedDifficulty}
              isLangOpen={isLangOpen}
              isLevelOpen={isLevelOpen}
              onLangOpenChange={setIsLangOpen}
              onLevelOpenChange={setIsLevelOpen}
              onSelectLocale={handleSelectLocale}
              onSelectDifficulty={handleSelectDifficulty}
            />

            <DashboardHero onChooseDifferentLanguage={handleHeroChooseLanguage} />

            <LearningOverview
              pronunciation={progressData?.overview.avg_pronunciation ?? null}
              accuracy={progressData?.overview.avg_accuracy ?? null}
              completeness={progressData?.overview.avg_completeness ?? null}
            />

            <motion.section
              aria-label="Continue learning and suggested focus"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.52, delay: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-2xl pb-gutter-2xl border-b border-light-outline-variant"
            >
              <ContinueLearning
                latestSession={latestSession}
                onOpenSessionResult={handleOpenSessionResult}
              />
              <SuggestedPractice
                weakWords={progressData?.weakWords ?? []}
                recurringPatterns={progressData?.recurringPatterns ?? []}
              />
            </motion.section>

            <RecentActivity
              sessions={progressData?.recentSessions ?? []}
              onOpenSessionResult={handleOpenSessionResult}
            />
          </main>
        )}

        <footer className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md border-t border-light-outline-variant/60">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            VOXTRACE · AUTHENTICATED WORKSPACE
          </span>
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            © 2026 VOXTRACE
          </span>
        </footer>
      </div>
    </MotionConfig>
  );
}
