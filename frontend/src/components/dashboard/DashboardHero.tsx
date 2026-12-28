import { motion } from 'motion/react';
import { Link } from 'react-router-dom';

export interface DashboardHeroProps {
  onChooseDifferentLanguage: () => void;
}

export function DashboardHero({ onChooseDifferentLanguage }: DashboardHeroProps) {
  return (
    <motion.section
      aria-labelledby="hero-heading"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.52, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden rounded-xl bg-forest-green text-on-forest-green px-gutter-xl md:px-gutter-2xl py-gutter-2xl"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
        <div className="lg:col-span-8 flex flex-col gap-gutter-md">
          <span className="font-mono text-mono-sm uppercase text-acid-lime">
            READY WHEN YOU ARE
          </span>
          <h2
            id="hero-heading"
            className="font-display text-display-lg-mobile md:text-display-lg text-on-forest-green text-balance"
          >
            Find your voice.
          </h2>
          <p className="font-body text-body-lg text-light-on-primary-container max-w-prose text-pretty">
            Continue improving your speaking, one passage at a time.
          </p>

          <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-sm">
            <motion.div whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.985 }}>
              <Link
                to="/practice"
                className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-acid-lime text-on-acid-lime px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-on-forest-green hover:text-forest-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acid-lime focus-visible:ring-offset-2 focus-visible:ring-offset-forest-green"
              >
                <span>Start Practicing</span>
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </motion.div>

            <button
              id="hero-change-lang-btn"
              type="button"
              onClick={onChooseDifferentLanguage}
              className="inline-flex items-center justify-center rounded-full border border-light-on-primary-container/50 bg-transparent text-on-forest-green px-gutter-lg py-gutter-md font-label text-label-lg transition-colors duration-state-change hover:border-acid-lime hover:text-acid-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acid-lime"
            >
              <span>Choose a different language</span>
            </button>
          </div>
        </div>

        {/* Architectural Acoustic Motif (subtle, Inversa-inspired) */}
        <div className="hidden lg:flex lg:col-span-4 items-center justify-end" aria-hidden="true">
          <div className="relative w-44 h-44 flex items-center justify-center">
            <svg viewBox="0 0 180 180" className="w-full h-full">
              <circle
                cx="90"
                cy="90"
                r="82"
                fill="none"
                stroke="#83A590"
                strokeOpacity="0.24"
                strokeWidth="1"
              />
              <circle
                cx="90"
                cy="90"
                r="58"
                fill="none"
                stroke="#83A590"
                strokeOpacity="0.32"
                strokeWidth="1"
                strokeDasharray="4 6"
              />
              <circle
                cx="90"
                cy="90"
                r="34"
                fill="none"
                stroke="#C8EA2B"
                strokeOpacity="0.55"
                strokeWidth="1.25"
              />
              <circle cx="90" cy="90" r="4" fill="#C8EA2B" />
            </svg>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
