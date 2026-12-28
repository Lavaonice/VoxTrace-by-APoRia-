import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { LanguageOption } from '../practice/LanguageDropdown';
import {
  formatDifficultyLabel,
  type DifficultyLevel,
} from '../../services/userPreferences';

const DIFFICULTY_OPTIONS: ReadonlyArray<DifficultyLevel> = [
  'beginner',
  'intermediate',
  'advanced',
];

export interface DashboardGreetingSelectorsProps {
  userName?: string;
  localeOptions: ReadonlyArray<LanguageOption>;
  selectedLocale: string;
  selectedDifficulty: DifficultyLevel;
  isLangOpen: boolean;
  isLevelOpen: boolean;
  onLangOpenChange: (open: boolean) => void;
  onLevelOpenChange: (open: boolean) => void;
  onSelectLocale: (locale: string) => void;
  onSelectDifficulty: (difficulty: DifficultyLevel) => void;
}

export function DashboardGreetingSelectors({
  userName = 'Learner',
  localeOptions,
  selectedLocale,
  selectedDifficulty,
  isLangOpen,
  isLevelOpen,
  onLangOpenChange,
  onLevelOpenChange,
  onSelectLocale,
  onSelectDifficulty,
}: DashboardGreetingSelectorsProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const langBtnRef = useRef<HTMLButtonElement | null>(null);
  const levelBtnRef = useRef<HTMLButtonElement | null>(null);

  const selectedLanguageLabel =
    localeOptions.find((l) => l.locale === selectedLocale)?.label ?? selectedLocale;

  useEffect(() => {
    if (!isLangOpen && !isLevelOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onLangOpenChange(false);
        onLevelOpenChange(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isLangOpen) {
          onLangOpenChange(false);
          langBtnRef.current?.focus();
        }
        if (isLevelOpen) {
          onLevelOpenChange(false);
          levelBtnRef.current?.focus();
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLangOpen, isLevelOpen, onLangOpenChange, onLevelOpenChange]);

  return (
    <motion.section
      aria-labelledby="greeting-heading"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.48, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg"
    >
      <div className="flex flex-col gap-gutter-xs">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant inline-flex items-center gap-gutter-xs">
          <span
            className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green"
            aria-hidden="true"
          />
          <span>OVERVIEW</span>
        </span>
        <h1
          id="greeting-heading"
          className="font-display text-display-lg-mobile md:text-display-lg text-forest-green text-balance"
        >
          Good morning, {userName}.
        </h1>
        <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
          Your space to build confidence in every conversation.
        </p>
      </div>

      {/* Compact Editorial Language & Proficiency Selectors */}
      <div ref={containerRef} className="flex flex-wrap items-center gap-gutter-md">
        {/* Language Selector */}
        <div className="relative">
          <button
            ref={langBtnRef}
            id="dash-lang-btn"
            type="button"
            aria-haspopup="listbox"
            aria-expanded={isLangOpen}
            onClick={() => {
              onLevelOpenChange(false);
              onLangOpenChange(!isLangOpen);
            }}
            className="inline-flex items-center gap-gutter-sm border-b border-light-outline-variant hover:border-forest-green py-gutter-xs font-label text-label-lg text-light-on-surface transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
          >
            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
              LANGUAGE
            </span>
            <span id="dash-lang-value" className="font-label text-label-lg text-forest-green">
              {selectedLanguageLabel}
            </span>
            <motion.span
              animate={{ rotate: isLangOpen ? 180 : 0 }}
              transition={{ duration: 0.18 }}
              className="material-symbols-outlined text-body-md text-light-on-surface-variant"
              aria-hidden="true"
            >
              expand_more
            </motion.span>
          </button>

          <AnimatePresence>
            {isLangOpen && (
              <motion.ul
                id="dash-lang-menu"
                role="listbox"
                aria-label="Select learning language"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-56 max-h-64 overflow-y-auto z-30 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest py-1 shadow-sm"
              >
                {localeOptions.map((opt) => {
                  const isSelected = opt.locale === selectedLocale;
                  return (
                    <li key={opt.locale}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onSelectLocale(opt.locale);
                          onLangOpenChange(false);
                        }}
                        className={`w-full text-left px-gutter-md py-gutter-xs font-body text-body-md transition-colors hover:bg-light-surface-container ${
                          isSelected
                            ? 'text-forest-green bg-light-surface-container-low'
                            : 'text-light-on-surface'
                        }`}
                      >
                        {opt.label}
                        {opt.experimental ? ' (Experimental)' : ''}
                      </button>
                    </li>
                  );
                })}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>

        <span className="text-light-outline-variant select-none" aria-hidden="true">
          /
        </span>

        {/* Proficiency Selector */}
        <div className="relative">
          <button
            ref={levelBtnRef}
            id="dash-level-btn"
            type="button"
            aria-haspopup="listbox"
            aria-expanded={isLevelOpen}
            onClick={() => {
              onLangOpenChange(false);
              onLevelOpenChange(!isLevelOpen);
            }}
            className="inline-flex items-center gap-gutter-sm border-b border-light-outline-variant hover:border-forest-green py-gutter-xs font-label text-label-lg text-light-on-surface transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
          >
            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
              LEVEL
            </span>
            <span id="dash-level-value" className="font-label text-label-lg text-forest-green">
              {formatDifficultyLabel(selectedDifficulty)}
            </span>
            <motion.span
              animate={{ rotate: isLevelOpen ? 180 : 0 }}
              transition={{ duration: 0.18 }}
              className="material-symbols-outlined text-body-md text-light-on-surface-variant"
              aria-hidden="true"
            >
              expand_more
            </motion.span>
          </button>

          <AnimatePresence>
            {isLevelOpen && (
              <motion.ul
                id="dash-level-menu"
                role="listbox"
                aria-label="Select proficiency level"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="absolute right-0 mt-2 w-44 z-30 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest py-1 shadow-sm"
              >
                {DIFFICULTY_OPTIONS.map((lvl) => {
                  const isSelected = lvl === selectedDifficulty;
                  return (
                    <li key={lvl}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onSelectDifficulty(lvl);
                          onLevelOpenChange(false);
                        }}
                        className={`w-full text-left px-gutter-md py-gutter-xs font-body text-body-md transition-colors hover:bg-light-surface-container ${
                          isSelected
                            ? 'text-forest-green bg-light-surface-container-low'
                            : 'text-light-on-surface'
                        }`}
                      >
                        {formatDifficultyLabel(lvl)}
                      </button>
                    </li>
                  );
                })}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.section>
  );
}
