import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import type { LanguageOption } from '../practice/LanguageDropdown';

export interface FirstTimeDashboardProps {
  localeOptions: ReadonlyArray<LanguageOption>;
  selectedLocale: string;
  onSelectLocale: (locale: string) => void;
}

export function FirstTimeDashboard({
  localeOptions,
  selectedLocale,
  onSelectLocale,
}: FirstTimeDashboardProps) {
  const featuredOptions = localeOptions.slice(0, 6);

  return (
    <main
      id="first-time-dashboard"
      className="flex-1 w-full max-w-[1200px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-xl md:py-section-sm flex flex-col gap-gutter-2xl md:gap-section-sm"
    >
      {/* Welcome & Language Configuration */}
      <motion.section
        aria-labelledby="welcome-heading"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.48, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col gap-gutter-lg"
      >
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant inline-flex items-center gap-gutter-xs">
          <span
            className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green"
            aria-hidden="true"
          />
          <span>GETTING STARTED</span>
        </span>
        <h1
          id="welcome-heading"
          className="font-display text-display-lg-mobile md:text-display-lg text-forest-green text-balance"
        >
          Welcome to VoxTrace.
        </h1>
        <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">
          A calm space to practice speaking aloud, receive word-level pronunciation feedback, and build steady confidence in your target language.
        </p>
      </motion.section>

      {/* First-Time Primary Hero */}
      <motion.section
        aria-labelledby="first-hero-heading"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.52, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-xl bg-forest-green text-on-forest-green px-gutter-xl md:px-gutter-2xl py-gutter-2xl flex flex-col gap-gutter-lg"
      >
        <div className="flex flex-col gap-gutter-sm">
          <span className="font-mono text-mono-sm uppercase text-acid-lime">
            YOUR FIRST SESSION
          </span>
          <h2
            id="first-hero-heading"
            className="font-display text-headline-lg-mobile md:text-headline-lg text-on-forest-green text-balance"
          >
            Begin with a short reading passage.
          </h2>
          <p className="font-body text-body-lg text-light-on-primary-container max-w-prose text-pretty">
            Choose your language below, then read a tailored passage aloud to establish your baseline pronunciation profile.
          </p>
        </div>

        {/* Inline Language Selector for First-Time Setup */}
        <div className="flex flex-wrap items-center gap-gutter-sm" role="group" aria-label="Select initial practice language">
          {featuredOptions.map((opt) => {
            const isSelected = opt.locale === selectedLocale;
            return (
              <button
                key={opt.locale}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectLocale(opt.locale)}
                className={`rounded-full border px-gutter-md py-gutter-xs font-label text-label-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acid-lime ${
                  isSelected
                    ? 'border-acid-lime bg-acid-lime text-on-acid-lime'
                    : 'border-light-on-primary-container/40 bg-transparent text-on-forest-green hover:border-acid-lime'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="pt-gutter-xs">
          <Link
            to="/practice"
            className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-acid-lime text-on-acid-lime px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-on-forest-green hover:text-forest-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acid-lime"
          >
            <span>Start Your First Practice</span>
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        </div>
      </motion.section>

      {/* Minimal 3-Step Workflow Explanation */}
      <motion.section
        aria-labelledby="workflow-heading"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.52, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col gap-gutter-lg border-t border-light-outline-variant pt-gutter-2xl"
      >
        <h2
          id="workflow-heading"
          className="font-mono text-mono-sm uppercase text-light-on-surface-variant"
        >
          HOW VOXTRACE WORKS
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-xl md:gap-gutter-2xl">
          <div className="flex flex-col gap-gutter-sm md:border-r md:border-light-outline-variant md:pr-gutter-xl">
            <span className="font-mono text-mono-sm text-forest-green tabular-nums">01</span>
            <h3 className="font-title text-title-lg text-light-on-surface">Choose a passage</h3>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              Select your language, proficiency level, and a topic—or let VoxTrace generate a fresh reading passage.
            </p>
          </div>

          <div className="flex flex-col gap-gutter-sm md:border-r md:border-light-outline-variant md:pr-gutter-xl">
            <span className="font-mono text-mono-sm text-forest-green tabular-nums">02</span>
            <h3 className="font-title text-title-lg text-light-on-surface">Read aloud naturally</h3>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              Speak at your own pace while live word tracking follows your voice without interrupting your rhythm.
            </p>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            <span className="font-mono text-mono-sm text-forest-green tabular-nums">03</span>
            <h3 className="font-title text-title-lg text-light-on-surface">
              Review word-level feedback
            </h3>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              See your pronunciation clarity, inspect individual words, and focus on the patterns that matter most.
            </p>
          </div>
        </div>
      </motion.section>
    </main>
  );
}
