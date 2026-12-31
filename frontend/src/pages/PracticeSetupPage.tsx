import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { SlideOutDrawer } from '../components/layout/SlideOutDrawer';
import {
  LanguageDropdown,
  type LanguageOption,
} from '../components/practice/LanguageDropdown';
import {
  SegmentedControl,
  type SegmentedOption,
} from '../components/practice/SegmentedControl';
import { TopicSelector } from '../components/practice/TopicSelector';
import { useAuth } from '../context/AuthContext';
import { GeneratedPassageResponse, voxtraceApi } from '../services/api';
import {
  loadPracticePreferences,
  savePracticePreferences,
} from '../services/userPreferences';

type DifficultyValue = 'beginner' | 'intermediate' | 'advanced';
type LengthLabel = 'Short' | 'Medium' | 'Long';
type PassageStyle = 'passage' | 'tongue_twister';
type ViewState = 'setup' | 'preview';

const FALLBACK_LOCALES: LanguageOption[] = [
  { locale: 'en-US', label: 'English (US)' },
  { locale: 'en-GB', label: 'English (UK)' },
  { locale: 'en-IN', label: 'English (India)' },
  { locale: 'es-ES', label: 'Spanish (Spain)' },
  { locale: 'fr-FR', label: 'French' },
  { locale: 'de-DE', label: 'German' },
  { locale: 'ko-KR', label: 'Korean' },
  { locale: 'zh-CN', label: 'Chinese (Simplified)' },
  { locale: 'ja-JP', label: 'Japanese' },
  { locale: 'hi-IN', label: 'Hindi' },
  { locale: 'ar-SA', label: 'Arabic (Saudi Arabia)' },
  { locale: 'ru-RU', label: 'Russian' },
  { locale: 'fa-IR', label: 'Persian', experimental: true },
  { locale: 'ps-AF', label: 'Pashto', experimental: true },
];

const PROFICIENCY_OPTIONS: ReadonlyArray<SegmentedOption<DifficultyValue>> = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

const LENGTH_OPTIONS: ReadonlyArray<SegmentedOption<LengthLabel>> = [
  { value: 'Short', label: 'Short' },
  { value: 'Medium', label: 'Medium' },
  { value: 'Long', label: 'Long' },
];

const LENGTH_TO_WORDS: Record<LengthLabel, number> = {
  Short: 24,
  Medium: 55,
  Long: 95,
};

const TOPICS: ReadonlyArray<string> = [
  'Everyday Life',
  'Travel',
  'Business',
  'Culture',
  'Education',
  'Technology',
  'Social Conversations',
  'Random',
];

const CONCRETE_TOPICS: ReadonlyArray<string> = TOPICS.filter((t) => t !== 'Random');

const TOPIC_TITLES: Record<string, string> = {
  'Everyday Life': 'Morning Rhythm and Everyday Moments',
  Travel: 'Arrivals Along the Coastal Route',
  Business: 'Alignment Before the Quarterly Review',
  Culture: 'Echoes of Shared Traditions',
  Education: 'Notes from the Seminar Table',
  Technology: 'Designing Calm Acoustic Tools',
  'Social Conversations': 'An Unhurried Table Conversation',
};

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function estimateReadingSeconds(wordCount: number): number {
  if (wordCount <= 0) return 15;
  return Math.max(10, Math.round(((wordCount / 115) * 60) / 5) * 5);
}

function buildPassageTitle(
  resolvedTopic: string | null,
  languageLabel: string,
  difficulty: DifficultyValue
): string {
  if (resolvedTopic && TOPIC_TITLES[resolvedTopic]) {
    return TOPIC_TITLES[resolvedTopic];
  }
  if (resolvedTopic) {
    return `${resolvedTopic} — Guided Reading`;
  }
  const diffLabel = difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
  return `${languageLabel} · ${diffLabel} Reading`;
}

export interface PracticeHandoffPayload {
  locale: string;
  languageLabel: string;
  difficulty: DifficultyValue;
  topic: string | null;
  length: LengthLabel;
  style?: PassageStyle;
  target_length_words: number;
  title: string;
  generatedPassage: GeneratedPassageResponse;
}

export function PracticeSetupPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { effectiveUserId, loading: authLoading } = useAuth();

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const openMenuBtnRef = useRef<HTMLButtonElement | null>(null);

  const routeLocale = (location.state as { locale?: string } | null)?.locale;
  const searchLocale = new URLSearchParams(location.search).get('locale');
  const initialPrefs = useMemo(() => loadPracticePreferences(), []);
  const [localeOptions, setLocaleOptions] = useState<LanguageOption[]>(FALLBACK_LOCALES);
  const [selectedLocale, setSelectedLocale] = useState<string>(
    searchLocale || routeLocale || initialPrefs.locale
  );
  const [difficulty, setDifficulty] = useState<DifficultyValue>(initialPrefs.difficulty);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [resolvedTopic, setResolvedTopic] = useState<string | null>(null);
  const [lengthLabel, setLengthLabel] = useState<LengthLabel>('Medium');
  const [passageStyle, setPassageStyle] = useState<PassageStyle>('passage');

  const [viewState, setViewState] = useState<ViewState>('setup');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [generatedPassage, setGeneratedPassage] = useState<GeneratedPassageResponse | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>('');

  useEffect(() => {
    const routeState = location.state as { fresh?: boolean } | null;
    if (routeState?.fresh) {
      setViewState('setup');
      setGeneratedPassage(null);
      setErrorMessage(null);
    }
  }, [location.state]);

  useEffect(() => {
    savePracticePreferences({ locale: selectedLocale, difficulty });
  }, [selectedLocale, difficulty]);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    voxtraceApi
      .getLocales(effectiveUserId)
      .then((res) => {
        if (!active || !res.locales?.length) return;
        const mapped: LanguageOption[] = res.locales.map((item) => ({
          locale: item.locale,
          label: item.name,
          experimental: item.experimental,
        }));
        setLocaleOptions(mapped);
      })
      .catch(() => {
        // Keep FALLBACK_LOCALES if backend is offline
      });
    return () => {
      active = false;
    };
  }, [effectiveUserId, authLoading]);

  const selectedLanguageLabel = useMemo(() => {
    return (
      localeOptions.find((opt) => opt.locale === selectedLocale)?.label ?? selectedLocale
    );
  }, [localeOptions, selectedLocale]);

  const difficultyDisplay =
    difficulty.charAt(0).toUpperCase() + difficulty.slice(1);

  const handleCloseMenu = (restoreFocus = true) => {
    setIsMenuOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => openMenuBtnRef.current?.focus({ preventScroll: true }));
    }
  };

  const handleToggleTopic = (topic: string) => {
    setSelectedTopic((prev) => (prev === topic ? null : topic));
  };

  const pickResolvedTopic = (): string | null => {
    if (!selectedTopic) return null;
    if (selectedTopic !== 'Random') return selectedTopic;
    const pool =
      resolvedTopic && CONCRETE_TOPICS.length > 1
        ? CONCRETE_TOPICS.filter((t) => t !== resolvedTopic)
        : CONCRETE_TOPICS;
    return pool[Math.floor(Math.random() * pool.length)] ?? CONCRETE_TOPICS[0];
  };

  const runGeneratePassage = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setErrorMessage(null);

    const effectiveTopic = pickResolvedTopic();
    const targetWords = LENGTH_TO_WORDS[lengthLabel];

    try {
      const response = await voxtraceApi.generatePassage(effectiveUserId, {
        locale: selectedLocale,
        difficulty,
        target_length_words: targetWords,
        style: passageStyle,
        ...(effectiveTopic ? { topic: effectiveTopic } : {}),
      });
      setResolvedTopic(effectiveTopic);
      setGeneratedPassage(response);
      const baseTitle = buildPassageTitle(effectiveTopic, selectedLanguageLabel, difficulty);
      setPreviewTitle(
        passageStyle === 'tongue_twister'
          ? `${selectedLanguageLabel} · ${difficultyDisplay} Tongue Twister`
          : baseTitle
      );
      setViewState('preview');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to generate a passage right now. Please check that the backend server is running.';
      setErrorMessage(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStartPractice = () => {
    if (!generatedPassage) return;

    const handoff: PracticeHandoffPayload = {
      locale: generatedPassage.locale || selectedLocale,
      languageLabel: selectedLanguageLabel,
      difficulty,
      topic: resolvedTopic,
      length: lengthLabel,
      style: passageStyle,
      target_length_words: LENGTH_TO_WORDS[lengthLabel],
      title: previewTitle,
      generatedPassage,
    };

    try {
      sessionStorage.setItem('voxtrace_practice_handoff', JSON.stringify(handoff));
    } catch {
      // Ignore storage quota errors
    }

    const params = new URLSearchParams({
      locale: handoff.locale,
      difficulty: handoff.difficulty,
      passage_id: generatedPassage.passage_id,
    });
    if (handoff.topic) {
      params.set('topic', handoff.topic.toLowerCase().replace(/\s+/g, '-'));
    }

    navigate(`/assess?${params.toString()}`, {
      state: { practiceHandoff: handoff },
    });
  };

  const summaryParts = [
    selectedLanguageLabel.toUpperCase(),
    difficulty.toUpperCase(),
    ...(selectedTopic ? [selectedTopic.toUpperCase()] : []),
    lengthLabel.toUpperCase(),
    ...(passageStyle === 'tongue_twister' ? ['TONGUE TWISTER'] : []),
  ];

  const wordCount = generatedPassage ? countWords(generatedPassage.text) : 0;
  const estSeconds = estimateReadingSeconds(wordCount);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen md:h-dvh md:overflow-hidden flex flex-col justify-between bg-light-surface text-light-on-surface font-body antialiased selection:bg-acid-lime selection:text-on-acid-lime">
        <SlideOutDrawer
          isOpen={isMenuOpen}
          onClose={handleCloseMenu}
          contextLabel="Practice Session"
          contextValue={`${selectedLanguageLabel} · ${difficultyDisplay}`}
          contextDescription="Configure a tailored reading exercise, preview the generated text, and launch directly into acoustic assessment."
          primaryCtaLabel="Reading Assessment"
          primaryCtaTo="/practice"
          secondaryCtaLabel="AI Coach"
          secondaryCtaTo="/ai-coach"
        />

        <PageHeader
          ref={openMenuBtnRef}
          onOpenMenu={() => setIsMenuOpen(true)}
          isMenuOpen={isMenuOpen}
          sessionIndicator={
            viewState === 'setup' ? 'PRACTICE SETUP · CONFIGURE' : 'PRACTICE SETUP · PREVIEW'
          }
          withBorder
        />

        <main className="flex-1 min-h-0 flex flex-col items-center justify-center px-page-margin-mobile md:px-page-margin py-gutter-lg md:py-gutter-xl">
          <div className="w-full max-w-[880px] mx-auto md:max-h-full md:min-h-0 flex flex-col justify-center">
            {errorMessage && (
              <motion.div
                role="alert"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-gutter-md flex items-center justify-between gap-gutter-md border border-light-error bg-light-error-container/40 text-light-on-error-container px-gutter-lg py-gutter-sm rounded-sm"
              >
                <span className="font-body text-body-md">{errorMessage}</span>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="font-mono text-mono-sm uppercase underline underline-offset-4 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-error"
                >
                  Dismiss
                </button>
              </motion.div>
            )}

            <AnimatePresence mode="wait">
              {viewState === 'setup' ? (
                <motion.section
                  key="practice-setup-config"
                  aria-label="Practice configuration"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-col gap-gutter-lg md:gap-gutter-xl"
                >
                  <div className="flex flex-col gap-gutter-xs">
                    <motion.h1
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                      className="font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance"
                    >
                      Make every word count.
                    </motion.h1>
                    <motion.p
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.46, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                      className="font-body text-body-md md:text-body-lg text-light-on-surface-variant text-pretty max-w-prose"
                    >
                      Create a personalized reading exercise and build confidence in your speaking.
                    </motion.p>
                  </div>

                  <div className="border-t border-b border-light-outline-variant py-gutter-lg md:py-gutter-xl flex flex-col gap-gutter-lg md:gap-gutter-xl">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg md:gap-gutter-xl items-start">
                      <LanguageDropdown
                        options={localeOptions}
                        selectedLocale={selectedLocale}
                        onSelect={(nextLocale) => {
                          setSelectedLocale(nextLocale);
                          savePracticePreferences({ locale: nextLocale, difficulty });
                        }}
                      />

                      <div className="md:col-span-7 flex flex-col gap-gutter-sm">
                        <span
                          id="proficiency-label"
                          className="font-mono text-mono-sm uppercase text-light-on-surface-variant"
                        >
                          PROFICIENCY LEVEL
                        </span>
                        <SegmentedControl
                          id="proficiency-segmented"
                          labelId="proficiency-label"
                          layoutId="proficiency-pill"
                          options={PROFICIENCY_OPTIONS}
                          value={difficulty}
                          onChange={(nextDifficulty) => {
                            setDifficulty(nextDifficulty);
                            savePracticePreferences({
                              locale: selectedLocale,
                              difficulty: nextDifficulty,
                            });
                          }}
                          compactPadding
                        />
                      </div>
                    </div>

                    <TopicSelector
                      topics={TOPICS}
                      selectedTopic={selectedTopic}
                      onToggleTopic={handleToggleTopic}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-end">
                      <div className="md:col-span-5 flex flex-col gap-gutter-sm">
                        <span
                          id="length-label"
                          className="font-mono text-mono-sm uppercase text-light-on-surface-variant"
                        >
                          PASSAGE LENGTH
                        </span>
                        <SegmentedControl
                          id="length-segmented"
                          labelId="length-label"
                          layoutId="length-pill"
                          options={LENGTH_OPTIONS}
                          value={lengthLabel}
                          onChange={setLengthLabel}
                        />
                      </div>

                      <div className="md:col-span-3 flex flex-col gap-gutter-sm">
                        <span
                          id="style-label"
                          className="font-mono text-mono-sm uppercase text-light-on-surface-variant"
                        >
                          MODE
                        </span>
                        <button
                          id="tongue-twister-toggle"
                          type="button"
                          aria-pressed={passageStyle === 'tongue_twister'}
                          aria-describedby="style-label"
                          onClick={() =>
                            setPassageStyle((prev) =>
                              prev === 'tongue_twister' ? 'passage' : 'tongue_twister'
                            )
                          }
                          className={`w-full inline-flex items-center justify-center gap-gutter-xs rounded-full border px-gutter-md py-gutter-sm min-h-[44px] font-mono text-mono-sm uppercase transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface ${
                            passageStyle === 'tongue_twister'
                              ? 'border-forest-green bg-acid-lime/45 text-forest-green font-medium'
                              : 'border-light-outline-variant bg-transparent text-light-on-surface-variant hover:border-forest-green/60 hover:text-light-on-surface'
                          }`}
                        >
                          {passageStyle === 'tongue_twister' && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-forest-green shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span>Tongue Twister</span>
                        </button>
                      </div>

                      <div className="md:col-span-4 flex md:justify-end">
                        <motion.button
                          id="generate-btn"
                          type="button"
                          disabled={isGenerating}
                          whileHover={isGenerating ? undefined : { scale: 1.01 }}
                          whileTap={isGenerating ? undefined : { scale: 0.985 }}
                          transition={{ duration: 0.14 }}
                          onClick={() => void runGeneratePassage()}
                          className="w-full md:w-auto inline-flex items-center justify-center gap-gutter-sm rounded-full bg-forest-green text-on-forest-green px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary disabled:opacity-80 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface"
                        >
                          {isGenerating && (
                            <motion.span
                              animate={{ opacity: [1, 0.35, 1], scale: [1, 0.8, 1] }}
                              transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                              className="w-2 h-2 rounded-full bg-acid-lime shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span>
                            {isGenerating
                              ? passageStyle === 'tongue_twister'
                                ? 'Twisting your exercise...'
                                : 'Preparing your passage...'
                              : passageStyle === 'tongue_twister'
                                ? 'Generate Twister'
                                : 'Generate Passage'}
                          </span>
                          {!isGenerating && (
                            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                              arrow_forward
                            </span>
                          )}
                        </motion.button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                    <span
                      id="config-summary-line"
                      className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums"
                    >
                      {summaryParts.join(' · ')}
                    </span>
                    <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                      STEP 01 OF 02 · SETUP
                    </span>
                  </div>
                </motion.section>
              ) : (
                <motion.section
                  key="practice-setup-preview"
                  aria-label="Generated passage preview"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-col gap-gutter-lg md:max-h-full md:min-h-0"
                >
                  <div className="shrink-0 flex flex-col gap-gutter-sm">
                    <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                      <span className="font-mono text-mono-sm uppercase text-forest-green inline-flex items-center gap-gutter-xs">
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green"
                          aria-hidden="true"
                        />
                        <span>
                          {generatedPassage?.style === 'tongue_twister'
                            ? 'YOUR GENERATED TONGUE TWISTER'
                            : 'YOUR GENERATED PASSAGE'}
                        </span>
                      </span>

                      <button
                        id="back-to-setup-btn"
                        type="button"
                        onClick={() => setViewState('setup')}
                        className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface-variant hover:text-forest-green transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
                      >
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          arrow_back
                        </span>
                        <span>Edit Configuration</span>
                      </button>
                    </div>

                    <motion.h2
                      id="preview-title"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.32, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
                      className="font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance"
                    >
                      {previewTitle}
                    </motion.h2>

                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.32, delay: 0.08 }}
                      className="flex flex-wrap items-center gap-x-gutter-lg gap-y-gutter-xs pt-gutter-xs"
                    >
                      <span
                        id="meta-lang-level"
                        className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums"
                      >
                        {selectedLanguageLabel.toUpperCase()} · {difficulty.toUpperCase()}
                      </span>
                      {resolvedTopic && (
                        <span
                          id="meta-topic"
                          className="font-mono text-mono-sm uppercase text-light-on-surface-variant"
                        >
                          {resolvedTopic.toUpperCase()}
                        </span>
                      )}
                      <span
                        id="meta-length"
                        className="font-mono text-mono-sm uppercase text-light-on-surface-variant"
                      >
                        {lengthLabel.toUpperCase()}
                      </span>
                      <span
                        id="meta-reading-time"
                        className="font-mono text-mono-sm uppercase text-forest-green tabular-nums"
                      >
                        ~{estSeconds} SEC READ
                      </span>
                      <span
                        id="meta-word-count"
                        className="font-mono text-mono-sm uppercase text-forest-green tabular-nums"
                      >
                        {wordCount} WORDS
                      </span>
                    </motion.div>
                  </div>

                  <motion.div
                    key={generatedPassage?.passage_id ?? 'passage-body'}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.34, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                    className="md:min-h-0 md:flex-1 md:overflow-y-auto border-t border-b border-light-outline-variant py-gutter-lg md:py-gutter-xl pr-gutter-xs flex flex-col gap-gutter-md"
                  >
                    <p
                      id="preview-passage-text"
                      className="font-headline text-headline-md text-light-on-surface text-pretty"
                    >
                      {generatedPassage?.text}
                    </p>

                    {generatedPassage?.meaning_en &&
                      generatedPassage.meaning_en !== generatedPassage.text && (
                        <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                          {generatedPassage.meaning_en}
                        </p>
                      )}

                    {generatedPassage?.rationale && (
                      <p className="font-mono text-mono-sm text-light-on-surface-variant">
                        {generatedPassage.rationale}
                      </p>
                    )}
                  </motion.div>

                  <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                    <motion.button
                      id="regenerate-btn"
                      type="button"
                      disabled={isGenerating}
                      whileHover={isGenerating ? undefined : { scale: 1.01 }}
                      whileTap={isGenerating ? undefined : { scale: 0.985 }}
                      onClick={() => void runGeneratePassage()}
                      className="inline-flex items-center justify-center gap-gutter-xs rounded-full border border-light-outline-variant bg-transparent text-light-on-surface px-gutter-lg py-gutter-md font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container disabled:opacity-60 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
                    >
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        refresh
                      </span>
                      <span>{isGenerating ? 'Preparing...' : 'Regenerate Passage'}</span>
                    </motion.button>

                    <motion.button
                      id="start-practice-btn"
                      type="button"
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={handleStartPractice}
                      className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-acid-lime text-on-acid-lime px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-forest-green hover:text-on-forest-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface"
                    >
                      <span>Start Practice with Passage</span>
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        arrow_forward
                      </span>
                    </motion.button>
                  </div>

                  <div className="shrink-0 flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-xs border-t border-light-outline-variant/60">
                    <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums">
                      {summaryParts.join(' · ')}
                    </span>
                    <span className="font-mono text-mono-sm uppercase text-forest-green tabular-nums">
                      STEP 02 OF 02 · PREVIEW
                    </span>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </div>
        </main>

        <footer className="shrink-0 w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-sm md:py-gutter-md flex items-center justify-between border-t border-light-outline-variant/60">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            VOXTRACE · PERSONALIZED PRACTICE SETUP
          </span>
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            © 2026 VOXTRACE
          </span>
        </footer>
      </div>
    </MotionConfig>
  );
}
