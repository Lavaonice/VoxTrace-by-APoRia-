import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GlobeCanvas, type GlobeLanguage } from '../components/landing/GlobeCanvas';
import { useAuth } from '../context/AuthContext';
import {
  loadPracticePreferences,
  resolveLocaleFromGlobeLang,
  saveSelectedPracticeLocale,
} from '../services/userPreferences';

const LANGUAGES: GlobeLanguage[] = [
  {
    id: 'english-us',
    name: 'English (US)',
    endonym: 'AMERICAN ENGLISH · INDO-EUROPEAN',
    region: 'United States & North America',
    focus: 'Rhotic vowels, flap T & stress timing',
    description:
      'Spoken across North America, American English highlights rhotic vowels, crisp sentence stress, and smooth connected rhythm.',
    lat: 39.8,
    lon: -98.6,
    highlightRadius: 15,
  },
  {
    id: 'english-uk',
    name: 'English (UK)',
    endonym: 'BRITISH ENGLISH · INDO-EUROPEAN',
    region: 'British Isles & United Kingdom',
    focus: 'Non-rhotic cadence & vowel clarity',
    description:
      'Rooted in the British Isles, British English emphasizes distinct long and short vowels, clear alveolar stops, and measured intonation.',
    lat: 53.5,
    lon: -2.5,
    highlightRadius: 10,
  },
  {
    id: 'english-india',
    name: 'English (India)',
    endonym: 'INDIAN ENGLISH · INDO-EUROPEAN',
    region: 'South Asia & Indian Subcontinent',
    focus: 'Syllable rhythm & crisp consonants',
    description:
      'Widely spoken across India, Indian English blends steady syllable-timed clarity with clear consonant articulation and expressive pacing.',
    lat: 22.6,
    lon: 79.0,
    highlightRadius: 13,
  },
  {
    id: 'hindi',
    name: 'Hindi',
    endonym: 'हिन्दी · INDO-ARYAN',
    region: 'Indo-Gangetic Plain, South Asia',
    focus: 'Aspiration & retroflex consonants',
    description:
      'Spoken across northern and central South Asia, Hindi distinguishes subtle aspirated stops and crisp retroflex articulation.',
    lat: 26.8,
    lon: 80.9,
    highlightRadius: 13,
  },
  {
    id: 'spanish',
    name: 'Spanish',
    endonym: 'ESPAÑOL · ROMANCE',
    region: 'Iberian Peninsula & Hispanic Americas',
    focus: 'Pure vowels & alveolar taps',
    description:
      'Bridging the Iberian Peninsula and the Americas, Spanish relies on five steady vowel qualities and crisp syllable-timed cadence.',
    lat: 40.4,
    lon: -3.7,
    highlightRadius: 11,
  },
  {
    id: 'french',
    name: 'French',
    endonym: 'FRANÇAIS · ROMANCE',
    region: 'Western Europe & Francophone World',
    focus: 'Nasal vowels & smooth liaison',
    description:
      'Shaped across Western Europe and global Francophone communities, French flows through linked phrases and resonant nasal vowels.',
    lat: 47.0,
    lon: 2.3,
    highlightRadius: 10,
  },
  {
    id: 'german',
    name: 'German',
    endonym: 'DEUTSCH · GERMANIC',
    region: 'Central Europe · Rhine & Danube',
    focus: 'Consonant clusters & glottal onset',
    description:
      'Anchored in Central Europe, German speech balances crisp initial vowel onsets with structured compound-word stress.',
    lat: 51.1,
    lon: 10.4,
    highlightRadius: 10,
  },
  {
    id: 'japanese',
    name: 'Japanese',
    endonym: '日本語 · JAPONIC',
    region: 'Japanese Archipelago',
    focus: 'Mora timing & pitch accent',
    description:
      'Spoken across the Japanese archipelago, natural fluency depends on even mora duration and subtle high-low pitch contours.',
    lat: 36.2,
    lon: 138.2,
    highlightRadius: 10,
  },
  {
    id: 'korean',
    name: 'Korean',
    endonym: '한국어 · KOREANIC',
    region: 'Korean Peninsula',
    focus: 'Lax, tense & aspirated stops',
    description:
      'Centered on the Korean Peninsula, spoken clarity comes from distinguishing three-way consonant tension and final-syllable assimilation.',
    lat: 36.5,
    lon: 127.8,
    highlightRadius: 9,
  },
  {
    id: 'mandarin',
    name: 'Mandarin',
    endonym: '普通话 · SINO-TIBETAN',
    region: 'Northern & Eastern China',
    focus: 'Four lexical tones & neutral tone',
    description:
      'Originating in the northern plains and spoken widely across East Asia, Mandarin carries lexical meaning in every pitch contour.',
    lat: 35.8,
    lon: 112.0,
    highlightRadius: 15,
  },
  {
    id: 'arabic',
    name: 'Arabic',
    endonym: 'العربية · SEMITIC',
    region: 'Arabian Peninsula, Levant & North Africa',
    focus: 'Pharyngeal & emphatic consonants',
    description:
      'Spanning the Arabian Peninsula, the Levant, and North Africa, Arabic features deep pharyngeal resonance and emphatic consonant pairs.',
    lat: 24.7,
    lon: 43.0,
    highlightRadius: 15,
  },
  {
    id: 'portuguese',
    name: 'Portuguese',
    endonym: 'PORTUGUÊS · ROMANCE',
    region: 'Western Iberia & Lusophone Atlantic',
    focus: 'Nasal diphthongs & vowel quality',
    description:
      'Born on the Atlantic edge of Iberia and thriving across continents, Portuguese blends open vowel melodies with rich nasal diphthongs.',
    lat: 39.4,
    lon: -8.2,
    highlightRadius: 10,
  },
  {
    id: 'russian',
    name: 'Russian',
    endonym: 'РУССКИЙ · SLAVIC',
    region: 'East European Plain & Eurasia',
    focus: 'Palatalization & vowel reduction',
    description:
      'Extending across the East European Plain and northern Eurasia, Russian contrasts hard and soft palatalized consonants with mobile stress.',
    lat: 56.0,
    lon: 42.0,
    highlightRadius: 16,
  },
  {
    id: 'italian',
    name: 'Italian',
    endonym: 'ITALIANO · ROMANCE',
    region: 'Italian Peninsula & Mediterranean',
    focus: 'Geminate consonants & open cadence',
    description:
      'Rooted in the Italian Peninsula, expressive Italian speech hinges on crisp double consonants and sustained stressed vowels.',
    lat: 42.8,
    lon: 12.6,
    highlightRadius: 10,
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const { isAuthenticated, isDemoMode, signOut } = useAuth();
  const [activeIndex, setActiveIndex] = useState(() => {
    const savedLocale = loadPracticePreferences().locale;
    const matchedIdx = LANGUAGES.findIndex(
      (lang) => resolveLocaleFromGlobeLang(lang.id) === savedLocale
    );
    return matchedIdx >= 0 ? matchedIdx : 0;
  });
  const [selectionTick, setSelectionTick] = useState(0);
  const [wheelHeight, setWheelHeight] = useState(360);

  const wheelElRef = useRef<HTMLDivElement | null>(null);
  const wheelCooldownRef = useRef(0);

  const activeLang = LANGUAGES[activeIndex];

  const persistGlobeLocale = (idx: number) => {
    const langId = LANGUAGES[idx]?.id;
    if (langId) {
      saveSelectedPracticeLocale(resolveLocaleFromGlobeLang(langId));
    }
  };

  const handlePracticeEntry = () => {
    const targetLocale = resolveLocaleFromGlobeLang(activeLang.id);
    saveSelectedPracticeLocale(targetLocale);
    if (isAuthenticated) {
      navigate('/practice', { state: { locale: targetLocale } });
    } else {
      navigate('/sign-in');
    }
  };

  const selectLanguage = (idx: number) => {
    setActiveIndex(idx);
    setSelectionTick((t) => t + 1);
    persistGlobeLocale(idx);
  };

  useEffect(() => {
    const updateHeight = () => {
      if (wheelElRef.current) {
        setWheelHeight(wheelElRef.current.clientHeight || 360);
      }
    };
    updateHeight();
    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, []);

  useEffect(() => {
    const wheelEl = wheelElRef.current;
    if (!wheelEl) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const now = Date.now();
      if (now - wheelCooldownRef.current < 90) return;
      wheelCooldownRef.current = now;
      const dir = e.deltaY > 0 ? 1 : -1;
      setActiveIndex((prev) => {
        const next = (prev + dir + LANGUAGES.length) % LANGUAGES.length;
        persistGlobeLocale(next);
        return next;
      });
      setSelectionTick((t) => t + 1);
    };

    wheelEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => wheelEl.removeEventListener('wheel', handleWheel);
  }, []);

  const centerY = wheelHeight / 2;
  const itemStep = wheelHeight < 300 ? 34 : 40;
  const total = LANGUAGES.length;

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased selection:bg-acid-lime selection:text-on-acid-lime">
      {/* HERO SECTION: INTERACTIVE LANGUAGE GLOBE + NAVIGATION */}
      <section
        id="hero"
        className="relative min-h-screen bg-paper-cream text-on-paper-cream flex flex-col justify-between overflow-hidden border-b border-light-outline-variant"
      >
        <header className="relative z-20 w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-lg flex items-center justify-between">
          <div className="flex items-center gap-gutter-lg">
            <a
              href="#hero"
              className="font-mono text-mono-md uppercase tracking-widest text-light-on-surface flex items-center gap-gutter-sm"
            >
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-forest-green" aria-hidden="true" />
              <span>VOXTRACE</span>
            </a>
          </div>

          <div className="flex items-center gap-gutter-sm">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center justify-center rounded-full px-gutter-md py-gutter-xs font-label text-label-lg text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container"
                >
                  <span>Sign out</span>
                </button>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center justify-center rounded-full bg-light-primary text-light-on-primary px-gutter-lg py-gutter-xs font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container"
                >
                  <span>Dashboard</span>
                </Link>
              </>
            ) : isDemoMode ? (
              <>
                <Link
                  to="/sign-in"
                  className="inline-flex items-center justify-center rounded-full px-gutter-md py-gutter-xs font-label text-label-lg text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container"
                >
                  <span>Sign in</span>
                </Link>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center justify-center rounded-full bg-light-primary text-light-on-primary px-gutter-lg py-gutter-xs font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container"
                >
                  <span>Demo Dashboard</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/sign-in"
                  className="inline-flex items-center justify-center rounded-full px-gutter-md py-gutter-xs font-label text-label-lg text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container"
                >
                  <span>Login</span>
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center rounded-full bg-light-primary text-light-on-primary px-gutter-lg py-gutter-xs font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container"
                >
                  <span>Register</span>
                </Link>
              </>
            )}
          </div>
        </header>

        {/* Main Interactive Globe Stage */}
        <main className="relative z-10 flex-1 w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-lg flex flex-col justify-center">
          <div className="flex flex-wrap items-center justify-between gap-gutter-md mb-gutter-lg md:mb-gutter-xl">
            <div className="flex items-center gap-gutter-sm">
              <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                Origin Language Explorer
              </span>
              <span className="text-light-outline-variant" aria-hidden="true">
                /
              </span>
              <span className="font-mono text-mono-sm uppercase text-forest-green">
                Scroll Wheel or Drag Globe
              </span>
            </div>
            <div className="hidden md:flex items-center gap-gutter-xs">
              <span className="inline-block w-2 h-2 rounded-full bg-acid-lime border border-forest-green" />
              <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                Interactive 3D Cartography
              </span>
            </div>
          </div>

          {/* 3-Part Origin Composition */}
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-gutter-xl">
            {/* Left: Curved Vertically Scrollable Language Wheel */}
            <div className="lg:col-span-3 order-2 lg:order-1 flex flex-col items-center lg:items-end">
              <div className="w-full max-w-[320px] lg:max-w-none flex flex-col items-center lg:items-end">
                <div className="flex items-center gap-gutter-sm mb-gutter-sm lg:pr-gutter-md">
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    Select Language
                  </span>
                  <div className="flex items-center gap-gutter-xs">
                    <button
                      id="wheel-prev"
                      type="button"
                      aria-label="Previous language"
                      onClick={() => selectLanguage((activeIndex - 1 + total) % total)}
                      className="w-7 h-7 rounded-full border border-light-outline-variant flex items-center justify-center text-light-on-surface hover:bg-light-surface-container transition-colors"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        keyboard_arrow_up
                      </span>
                    </button>
                    <button
                      id="wheel-next"
                      type="button"
                      aria-label="Next language"
                      onClick={() => selectLanguage((activeIndex + 1) % total)}
                      className="w-7 h-7 rounded-full border border-light-outline-variant flex items-center justify-center text-light-on-surface hover:bg-light-surface-container transition-colors"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        keyboard_arrow_down
                      </span>
                    </button>
                  </div>
                </div>

                <div
                  ref={wheelElRef}
                  id="language-wheel"
                  role="listbox"
                  aria-label="Practice languages"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                      e.preventDefault();
                      selectLanguage((activeIndex + 1) % total);
                    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                      e.preventDefault();
                      selectLanguage((activeIndex - 1 + total) % total);
                    }
                  }}
                  className="relative w-full h-[260px] md:h-[360px] overflow-hidden select-none cursor-ns-resize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded-lg"
                >
                  <div id="wheel-track" className="relative w-full h-full">
                    {LANGUAGES.map((lang, idx) => {
                      let offset = idx - activeIndex;
                      if (offset > total / 2) offset -= total;
                      if (offset < -total / 2) offset += total;
                      const absOffset = Math.abs(offset);
                      const y = centerY + offset * itemStep - 16;
                      const curveX = Math.pow(absOffset, 1.45) * -9;
                      const scale = Math.max(0.76, 1 - absOffset * 0.055);
                      const opacity = absOffset > 3.6 ? 0 : 1;
                      const isSelected = idx === activeIndex;

                      return (
                        <button
                          key={lang.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => selectLanguage(idx)}
                          style={{
                            transform: `translate3d(${curveX}px, ${y}px, 0) scale(${scale})`,
                            opacity,
                            pointerEvents: absOffset > 3.6 ? 'none' : 'auto',
                          }}
                          className="absolute right-0 w-full flex items-center justify-center lg:justify-end gap-gutter-sm py-gutter-xs transition-transform duration-300 ease-out cursor-pointer focus-visible:outline-none"
                        >
                          <span
                            className={`wheel-label font-headline transition-colors duration-200 ${
                              isSelected
                                ? 'text-headline-md text-light-on-surface font-medium'
                                : 'text-headline-sm text-light-on-surface-variant'
                            }`}
                          >
                            {lang.name}
                          </span>
                          <span
                            className="wheel-dot w-2 h-2 rounded-full bg-forest-green transition-opacity duration-200"
                            style={{ opacity: isSelected ? 1 : 0 }}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Center: Interactive Dotted 3D Globe */}
            <div className="lg:col-span-6 order-1 lg:order-2 flex flex-col items-center justify-center">
              <div className="relative w-full max-w-[340px] sm:max-w-[420px] md:max-w-[500px] aspect-square flex items-center justify-center">
                <GlobeCanvas activeLanguage={activeLang} selectionTick={selectionTick} />
              </div>
            </div>

            {/* Right: Active Language Readout */}
            <div className="lg:col-span-3 order-3 flex flex-col gap-gutter-md lg:pl-gutter-md border-t lg:border-t-0 border-light-outline-variant pt-gutter-lg lg:pt-0">
              <div className="flex items-center gap-gutter-sm">
                <span id="lang-counter" className="font-mono text-mono-md text-light-on-surface tabular-nums">
                  {String(activeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
                </span>
                <span className="inline-flex items-center rounded-full bg-acid-lime px-gutter-sm py-gutter-xs font-mono text-mono-sm uppercase text-on-acid-lime">
                  <span>Active</span>
                </span>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <h1 id="lang-name" className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface">
                  {activeLang.name}
                </h1>
                <p id="lang-endonym" className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                  {activeLang.endonym}
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-1 gap-gutter-md py-gutter-sm border-y border-light-outline-variant">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    Historical Region
                  </span>
                  <span id="lang-region" className="font-label text-label-lg text-light-on-surface">
                    {activeLang.region}
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    Acoustic Focus
                  </span>
                  <span id="lang-focus" className="font-label text-label-lg text-light-on-surface">
                    {activeLang.focus}
                  </span>
                </div>
              </div>

              <p id="lang-desc" className="font-body text-body-md text-light-on-surface-variant text-pretty">
                {activeLang.description}
              </p>

              <div className="pt-gutter-xs">
                <button
                  type="button"
                  onClick={handlePracticeEntry}
                  className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-light-primary text-light-on-primary px-gutter-lg py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    mic
                  </span>
                  <span id="lang-cta-label">Practice {activeLang.name}</span>
                </button>
              </div>
            </div>
          </div>
        </main>

        {/* Bottom Scroll Cue */}
        <footer className="relative z-10 w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-lg flex items-center justify-between border-t border-light-outline-variant/60">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            AI Speech Assessment &amp; Learner Memory
          </span>
          <a
            href="#introduction"
            className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface hover:text-forest-green transition-colors"
          >
            <span>Scroll to Explore</span>
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              south
            </span>
          </a>
        </footer>
      </section>

      {/* EDITORIAL INTRODUCTION */}
      <section
        id="introduction"
        className="bg-light-surface text-light-on-surface py-section-md md:py-section-lg border-b border-light-outline-variant"
      >
        <div className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            <div className="lg:col-span-3">
              <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                00 — Introduction
              </span>
            </div>
            <div className="lg:col-span-9 flex flex-col gap-gutter-xl">
              <h2 className="font-display text-display-xl-mobile md:text-display-xl text-light-on-surface text-balance">
                Where speech meets intelligence.
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-start">
                <p className="md:col-span-8 font-body text-body-lg text-light-on-surface-variant text-pretty max-w-prose">
                  VoxTrace transforms the way people understand and improve their spoken language through intelligent speech assessment, personalized AI feedback and persistent learner memory.
                </p>
                <div className="md:col-span-4 flex flex-col gap-gutter-sm border-l border-light-outline-variant pl-gutter-lg">
                  <span className="font-mono text-mono-sm uppercase text-forest-green">Beyond Drills</span>
                  <p className="font-body text-body-md text-light-on-surface-variant text-balance">
                    Every spoken session is measured acoustically, interpreted with context, and remembered across time.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURE STORYTELLING */}
      <div id="features" className="bg-light-surface">
        {/* FEATURE 01 — INTELLIGENT SPEECH ASSESSMENT */}
        <section className="py-section-md md:py-section-lg border-b border-light-outline-variant">
          <div className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-2xl items-center">
              <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
                <span className="font-mono text-mono-sm uppercase text-forest-green">
                  01 — Intelligent Speech Assessment
                </span>
                <h3 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance">
                  We hear more than words.
                </h3>
                <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                  VoxTrace evaluates your spoken recording across four foundational acoustic dimensions, turning raw audio into clear, actionable phonetic insight.
                </p>
                <dl className="grid grid-cols-2 gap-x-gutter-lg gap-y-gutter-md pt-gutter-md border-t border-light-outline-variant">
                  <div className="flex flex-col gap-gutter-xs">
                    <dt className="font-mono text-mono-sm uppercase text-light-on-surface">Pronunciation</dt>
                    <dd className="font-body text-body-md text-light-on-surface-variant">Phoneme clarity &amp; articulation</dd>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <dt className="font-mono text-mono-sm uppercase text-light-on-surface">Accuracy</dt>
                    <dd className="font-body text-body-md text-light-on-surface-variant">Word-by-word fidelity</dd>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <dt className="font-mono text-mono-sm uppercase text-light-on-surface">Fluency</dt>
                    <dd className="font-body text-body-md text-light-on-surface-variant">Natural pacing &amp; phrasing</dd>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <dt className="font-mono text-mono-sm uppercase text-light-on-surface">Completeness</dt>
                    <dd className="font-body text-body-md text-light-on-surface-variant">Full passage coverage</dd>
                  </div>
                </dl>
              </div>

              <div className="lg:col-span-7">
                <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant pb-gutter-md">
                    <div className="flex items-center gap-gutter-sm">
                      <span className="w-2.5 h-2.5 rounded-full bg-acid-lime border border-forest-green" aria-hidden="true" />
                      <span className="font-mono text-mono-sm uppercase text-light-on-surface">
                        Acoustic Analysis · Reading Passage 04
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      00:14.8 SEC
                    </span>
                  </div>

                  <p className="font-headline text-headline-sm text-light-on-surface leading-relaxed">
                    &ldquo;The{' '}
                    <span className="bg-light-secondary-container text-light-on-secondary-container px-gutter-xs rounded-sm">
                      morning
                    </span>{' '}
                    light moved{' '}
                    <span className="bg-acid-lime/60 text-on-acid-lime px-gutter-xs rounded-sm underline decoration-forest-green">
                      steadily
                    </span>{' '}
                    across the valley.&rdquo;
                  </p>

                  <div className="py-gutter-md">
                    <svg
                      viewBox="0 0 600 110"
                      className="w-full h-28"
                      role="img"
                      aria-label="Speech assessment waveform showing phoneme peaks and fluency rhythm"
                    >
                      <line x1="0" y1="55" x2="600" y2="55" stroke="#C1C8C2" strokeWidth="1" strokeDasharray="3 3" />
                      <g fill="#1B3B2B">
                        <rect x="12" y="42" width="4" height="26" rx="2" />
                        <rect x="24" y="32" width="4" height="46" rx="2" />
                        <rect x="36" y="20" width="4" height="70" rx="2" />
                        <rect x="48" y="38" width="4" height="34" rx="2" />
                        <rect x="60" y="46" width="4" height="18" rx="2" />
                        <rect x="72" y="26" width="4" height="58" rx="2" />
                        <rect x="84" y="14" width="4" height="82" rx="2" />
                        <rect x="96" y="30" width="4" height="50" rx="2" />
                        <rect x="108" y="40" width="4" height="30" rx="2" />
                        <rect x="120" y="48" width="4" height="14" rx="2" />
                        <rect x="144" y="34" width="4" height="42" rx="2" />
                        <rect x="156" y="22" width="4" height="66" rx="2" />
                        <rect x="168" y="12" width="4" height="86" rx="2" />
                        <rect x="180" y="28" width="4" height="54" rx="2" />
                        <rect x="192" y="42" width="4" height="26" rx="2" />
                        <rect x="216" y="24" width="4" height="62" rx="2" fill="#EAB308" />
                        <rect x="228" y="16" width="4" height="78" rx="2" fill="#C8EA2B" />
                        <rect x="240" y="10" width="4" height="90" rx="2" fill="#C8EA2B" />
                        <rect x="252" y="20" width="4" height="70" rx="2" fill="#EAB308" />
                        <rect x="264" y="34" width="4" height="42" rx="2" fill="#1B3B2B" />
                        <rect x="276" y="44" width="4" height="22" rx="2" />
                        <rect x="300" y="30" width="4" height="50" rx="2" />
                        <rect x="312" y="18" width="4" height="74" rx="2" />
                        <rect x="324" y="26" width="4" height="58" rx="2" />
                        <rect x="336" y="38" width="4" height="34" rx="2" />
                        <rect x="348" y="46" width="4" height="18" rx="2" />
                        <rect x="372" y="22" width="4" height="66" rx="2" />
                        <rect x="384" y="14" width="4" height="82" rx="2" />
                        <rect x="396" y="28" width="4" height="54" rx="2" />
                        <rect x="408" y="40" width="4" height="30" rx="2" />
                        <rect x="432" y="32" width="4" height="46" rx="2" />
                        <rect x="444" y="18" width="4" height="74" rx="2" />
                        <rect x="456" y="26" width="4" height="58" rx="2" />
                        <rect x="468" y="38" width="4" height="34" rx="2" />
                        <rect x="480" y="46" width="4" height="18" rx="2" />
                        <rect x="504" y="28" width="4" height="54" rx="2" />
                        <rect x="516" y="20" width="4" height="70" rx="2" />
                        <rect x="528" y="34" width="4" height="42" rx="2" />
                        <rect x="540" y="44" width="4" height="22" rx="2" />
                        <rect x="552" y="48" width="4" height="14" rx="2" />
                        <rect x="564" y="50" width="4" height="10" rx="2" />
                        <rect x="576" y="52" width="4" height="6" rx="2" />
                      </g>
                    </svg>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md pt-gutter-md border-t border-light-outline-variant">
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">Pronunciation</span>
                      <span className="font-headline text-headline-md text-light-on-surface tabular-nums">88%</span>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">Accuracy</span>
                      <span className="font-headline text-headline-md text-light-on-surface tabular-nums">94%</span>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">Fluency</span>
                      <span className="font-headline text-headline-md text-light-on-surface tabular-nums">86%</span>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">Completeness</span>
                      <span className="font-headline text-headline-md text-forest-green tabular-nums">100%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FEATURE 02 — PERSONALIZED AI FEEDBACK */}
        <section className="py-section-md md:py-section-lg bg-light-surface-container-low border-b border-light-outline-variant">
          <div className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-2xl items-center">
              <div className="lg:col-span-7 order-2 lg:order-1">
                <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
                  <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-md">
                    <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                      VoxTrace Coach · Interpretation
                    </span>
                    <span className="font-mono text-mono-sm uppercase text-forest-green">Tailored Guidance</span>
                  </div>

                  <div className="flex flex-col gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs border-l-2 border-forest-green pl-gutter-md">
                      <span className="font-mono text-mono-sm uppercase text-forest-green">Assessment Summary</span>
                      <p className="font-body text-body-lg text-light-on-surface text-pretty">
                        Your pacing across the opening phrase was steady and complete. On{' '}
                        <span className="font-medium underline decoration-acid-lime decoration-2">
                          &ldquo;steadily&rdquo;
                        </span>
                        , the unstressed middle vowel shortened slightly into the final consonant.
                      </p>
                    </div>

                    <div className="self-end max-w-md rounded-lg bg-light-surface-container p-gutter-md border border-light-outline-variant">
                      <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant block mb-gutter-xs">
                        Learner
                      </span>
                      <p className="font-body text-body-md text-light-on-surface">
                        Should I slow down before the &ldquo;-ily&rdquo; ending, or soften the &ldquo;d&rdquo; sound?
                      </p>
                    </div>

                    <div className="rounded-lg bg-forest-green text-on-forest-green p-gutter-lg flex flex-col gap-gutter-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-mono-sm uppercase text-acid-lime">
                          Recommended Micro-Practice
                        </span>
                        <span className="font-mono text-mono-sm text-light-on-primary-container">20 SEC</span>
                      </div>
                      <p className="font-body text-body-md text-on-forest-green text-pretty">
                        Keep your normal tempo, but give the central syllable a light tap:{' '}
                        <span className="font-mono text-acid-lime">STEH-dih-lee</span>. Try repeating the pair
                        &ldquo;steady / steadily&rdquo; twice.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 order-1 lg:order-2 flex flex-col gap-gutter-lg">
                <span className="font-mono text-mono-sm uppercase text-forest-green">
                  02 — Personalized AI Feedback
                </span>
                <h3 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance">
                  Feedback that understands you.
                </h3>
                <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                  Raw scores alone rarely tell you what to adjust. VoxTrace interprets your acoustic assessment and translates it into calm, specific guidance matched to your ear and pace.
                </p>
                <div className="flex items-center gap-gutter-md pt-gutter-sm border-t border-light-outline-variant">
                  <span className="material-symbols-outlined text-forest-green" aria-hidden="true">
                    forum
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant">
                    Ask follow-up questions about articulation, rhythm, or phrasing right inside your session.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FEATURE 03 — PERSISTENT AI MEMORY */}
        <section className="py-section-md md:py-section-lg border-b border-light-outline-variant">
          <div className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-2xl items-start">
              <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
                <span className="font-mono text-mono-sm uppercase text-forest-green">
                  03 — Persistent AI Memory
                </span>
                <h3 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance">
                  Every conversation builds understanding.
                </h3>
                <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                  Instead of starting from zero each day, VoxTrace maintains a structured learner memory across sessions—recording what matters for your voice.
                </p>
                <ul className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                  {[
                    'Learner preferences & pace',
                    'Recurring pronunciation difficulties',
                    'Learning goals & focus areas',
                    'Historical observations across sessions',
                    'Personalized feedback preferences',
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-gutter-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-forest-green" aria-hidden="true" />
                      <span className="font-body text-body-md text-light-on-surface">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-7">
                <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-low p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-md">
                    <span className="font-mono text-mono-sm uppercase text-light-on-surface">
                      Learner Memory Ledger
                    </span>
                    <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                      Persistent Across Sessions
                    </span>
                  </div>

                  <div className="flex flex-col divide-y divide-light-outline-variant">
                    <div className="py-gutter-md grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-center">
                      <span className="sm:col-span-3 font-mono text-mono-sm uppercase text-light-on-surface-variant">
                        Goal
                      </span>
                      <div className="sm:col-span-9 flex flex-col gap-gutter-xs">
                        <span className="font-title text-title-lg text-light-on-surface text-balance">
                          Conversational clarity for technical presentations
                        </span>
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          Prioritizes natural phrasing and multi-syllable word stress.
                        </span>
                      </div>
                    </div>

                    <div className="py-gutter-md grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-center">
                      <span className="sm:col-span-3 font-mono text-mono-sm uppercase text-light-on-surface-variant">
                        Recurring Pattern
                      </span>
                      <div className="sm:col-span-9 flex flex-col gap-gutter-xs">
                        <span className="font-title text-title-lg text-light-on-surface text-balance">
                          Final consonant clusters (-sts, -nds)
                        </span>
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          Observed in Sessions 04, 07, and 11; noticeably steadier in Session 14.
                        </span>
                      </div>
                    </div>

                    <div className="py-gutter-md grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-center">
                      <span className="sm:col-span-3 font-mono text-mono-sm uppercase text-light-on-surface-variant">
                        Feedback Style
                      </span>
                      <div className="sm:col-span-9 flex flex-col gap-gutter-xs">
                        <span className="font-title text-title-lg text-light-on-surface text-balance">
                          Concise phonetic cues over technical jargon
                        </span>
                        <span className="font-body text-body-md text-light-on-surface-variant">
                          Prefers syllable-stress notation and one micro-drill per passage.
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FEATURE 04 — CONTINUOUS IMPROVEMENT */}
        <section className="py-section-md md:py-section-lg bg-forest-green text-on-forest-green border-b border-light-outline-variant">
          <div className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-2xl items-center">
              <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
                <span className="font-mono text-mono-sm uppercase text-acid-lime">
                  04 — Continuous Improvement
                </span>
                <h3 className="font-display text-display-lg-mobile md:text-display-lg text-on-forest-green text-balance">
                  Progress that moves with you.
                </h3>
                <p className="font-body text-body-lg text-light-on-primary-container text-pretty">
                  Previous assessments and stored learner observations directly inform future practice sessions—so every new passage meets you where your voice is today.
                </p>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-lg border border-light-on-primary-container/30 bg-light-primary p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
                  <div className="flex items-center justify-between border-b border-light-on-primary-container/30 pb-gutter-md">
                    <span className="font-mono text-mono-sm uppercase text-light-on-primary-container">
                      Trajectory · Sessions 01 → 14
                    </span>
                    <span className="font-mono text-mono-sm text-acid-lime tabular-nums">+16% Fluency</span>
                  </div>

                  <svg
                    viewBox="0 0 480 160"
                    className="w-full h-40"
                    role="img"
                    aria-label="Progress trajectory chart across 14 practice sessions"
                  >
                    <line x1="20" y1="130" x2="460" y2="130" stroke="#83A590" strokeOpacity="0.3" strokeWidth="1" />
                    <line
                      x1="20"
                      y1="85"
                      x2="460"
                      y2="85"
                      stroke="#83A590"
                      strokeOpacity="0.2"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                    <line
                      x1="20"
                      y1="40"
                      x2="460"
                      y2="40"
                      stroke="#83A590"
                      strokeOpacity="0.2"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                    <path
                      d="M 28 118 C 90 112, 130 98, 180 90 C 240 80, 290 66, 350 52 C 390 42, 425 36, 452 28"
                      fill="none"
                      stroke="#C8EA2B"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <circle cx="28" cy="118" r="4" fill="#83A590" />
                    <circle cx="180" cy="90" r="4" fill="#83A590" />
                    <circle cx="350" cy="52" r="4" fill="#C8EA2B" />
                    <circle cx="452" cy="28" r="6" fill="#C8EA2B" />
                  </svg>

                  <div className="grid grid-cols-3 gap-gutter-md pt-gutter-sm border-t border-light-on-primary-container/30">
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-mono text-mono-sm uppercase text-light-on-primary-container">Baseline</span>
                      <span className="font-title text-title-lg text-on-forest-green tabular-nums">72%</span>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-mono text-mono-sm uppercase text-light-on-primary-container">Sessions</span>
                      <span className="font-title text-title-lg text-on-forest-green tabular-nums">14</span>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-mono text-mono-sm uppercase text-light-on-primary-container">Current</span>
                      <span className="font-title text-title-lg text-acid-lime tabular-nums">88%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* HOW VOXTRACE WORKS */}
      <section
        id="how-it-works"
        className="bg-light-surface text-light-on-surface py-section-md md:py-section-lg border-b border-light-outline-variant"
      >
        <div className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-2xl">
            <div className="lg:col-span-4 flex flex-col gap-gutter-md">
              <span className="font-mono text-mono-sm uppercase text-forest-green">How VoxTrace Works</span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface text-balance">
                From language selection to lasting fluency.
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Six deliberate stages connect acoustic measurement with long-term learner memory.
              </p>
            </div>

            <ol className="lg:col-span-8 flex flex-col divide-y divide-light-outline-variant border-t border-b border-light-outline-variant">
              {[
                ['01 — SELECT', 'Select your language', 'Explore the interactive globe and select a language.'],
                ['02 — SPEAK', 'Start speaking', 'Receive a reading passage and record your speech.'],
                ['03 — ASSESS', 'Get assessed', 'Your speech is evaluated and performance metrics are generated.'],
                ['04 — FEEDBACK', 'Receive personalized feedback', 'AI interprets the assessment and provides recommendations.'],
                [
                  '05 — MEMORY',
                  'Build your learner memory',
                  'Relevant preferences, observations and learning information are maintained for future sessions.',
                ],
                [
                  '06 — IMPROVE',
                  'Improve continuously',
                  'Future practice sessions can use historical learner information to provide more personalized experiences.',
                ],
              ].map(([step, title, desc]) => (
                <li key={step} className="py-gutter-lg grid grid-cols-1 sm:grid-cols-12 gap-gutter-md items-baseline">
                  <span className="sm:col-span-3 font-mono text-mono-md text-forest-green tabular-nums">{step}</span>
                  <div className="sm:col-span-9 flex flex-col gap-gutter-xs">
                    <h3 className="font-title text-title-lg text-light-on-surface">{title}</h3>
                    <p className="font-body text-body-md text-light-on-surface-variant">{desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section
        id="cta"
        className="bg-paper-cream text-on-paper-cream py-section-md md:py-section-lg border-b border-light-outline-variant"
      >
        <div className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin flex flex-col items-start gap-gutter-xl">
          <span className="font-mono text-mono-sm uppercase text-forest-green">Begin Your Practice</span>
          <h2 className="font-display text-display-xl-mobile md:text-display-xl text-light-on-surface text-balance">
            Your voice. Your journey.
          </h2>
          <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">
            Discover a smarter way to understand, practice and improve your speech.
          </p>
          <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-sm">
            <button
              type="button"
              onClick={handlePracticeEntry}
              className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-light-primary text-light-on-primary px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                mic
              </span>
              <span>Start Practicing</span>
            </button>
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant bg-transparent text-light-on-surface px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-surface-container"
              >
                <span>Go to Dashboard</span>
              </Link>
            ) : (
              <Link
                to="/register"
                className="inline-flex items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant bg-transparent text-light-on-surface px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-surface-container"
              >
                <span>Create Account</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* LANDING FOOTER */}
      <footer className="bg-light-surface text-light-on-surface py-gutter-2xl">
        <div className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-lg">
          <div className="flex items-center gap-gutter-md">
            <span className="font-mono text-mono-md uppercase tracking-widest text-light-on-surface">
              VOXTRACE
            </span>
            <span className="text-light-outline-variant" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
              Speech Assessment &amp; Learner Memory
            </span>
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-gutter-lg">
            <a
              href="#hero"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors"
            >
              Language Globe
            </a>
            <a
              href="#introduction"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors"
            >
              Introduction
            </a>
            <a
              href="#features"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors"
            >
              Capabilities
            </a>
            <a
              href="#how-it-works"
              className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors"
            >
              How It Works
            </a>
          </nav>
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">© 2026 VOXTRACE</span>
        </div>
      </footer>
    </div>
  );
}
