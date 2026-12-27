import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { ONBOARDING_QUESTIONS } from '../../data/onboardingQuestions';
import type { OnboardingAnswers } from '../../hooks/useOnboardingState';
import { swingVariants } from './QuestionPanel';

export interface CompletionScreenProps {
  answers: OnboardingAnswers;
  direction: 1 | -1;
  onBack: () => void;
  onEditStep: (stepIndex: number) => void;
}

export function CompletionScreen({
  answers,
  direction,
  onBack,
  onEditStep,
}: CompletionScreenProps) {
  const [phase, setPhase] = useState<1 | 2 | 3>(1);

  useEffect(() => {
    const t1 = setTimeout(() => setPhase(2), 550);
    const t2 = setTimeout(() => setPhase(3), 1150);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const progressPct = phase === 1 ? 38 : phase === 2 ? 74 : 100;

  return (
    <motion.section
      key="onboarding-complete"
      custom={direction}
      variants={swingVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      style={{ transformOrigin: '92% 96%', transformStyle: 'preserve-3d' }}
      aria-label="Preparing your speaking experience"
      className="w-full grid grid-cols-1 lg:grid-cols-12 border border-light-outline-variant bg-light-surface-container-lowest rounded-sm overflow-hidden"
    >
      {/* LEFT PANEL */}
      <div className="lg:col-span-7 bg-light-surface-container-lowest px-gutter-xl md:px-gutter-2xl py-gutter-2xl md:py-section-sm flex flex-col justify-between gap-gutter-2xl border-b lg:border-b-0 lg:border-r border-light-outline-variant">
        <div className="flex flex-col gap-gutter-lg">
          <span className="font-mono text-mono-sm uppercase text-forest-green">
            {phase < 3 ? 'CALIBRATING LEARNER PROFILE' : 'LEARNER PROFILE READY'}
          </span>

          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-forest-green text-balance">
            Preparing your speaking experience.
          </h1>

          <p className="font-body text-body-lg text-light-on-surface-variant text-pretty max-w-prose">
            VoxTrace is tailoring your reading passages, pronunciation focus, and session cadence around your preferences.
          </p>
        </div>

        <div className="flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-sm">
            <div
              className="calibration-track w-full h-px bg-light-outline-variant"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Profile preparation progress"
            >
              <div
                className="calibration-fill h-full w-full bg-forest-green"
                style={{ transform: `scaleX(${progressPct / 100})` }}
              />
            </div>
            <div className="flex items-center justify-between gap-gutter-md">
              <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums">
                {phase < 3 ? `CALIBRATING · ${progressPct}%` : 'PROFILE READY · 100%'}
              </span>
              <span
                className="inline-block w-2 h-2 rounded-full bg-acid-lime border border-forest-green"
                aria-hidden="true"
              />
            </div>
          </div>

          <ul className="flex flex-col gap-gutter-md pt-gutter-md border-t border-light-outline-variant/60">
            <li
              data-state={phase === 1 ? 'active' : 'done'}
              className="calibration-step flex items-center gap-gutter-md"
            >
              <span className="calibration-dot w-2.5 h-2.5 rounded-full border shrink-0" aria-hidden="true" />
              <span className="font-mono text-mono-sm uppercase">
                01 · CALIBRATING PASSAGE DIFFICULTY
              </span>
            </li>
            <li
              data-state={phase < 2 ? 'pending' : phase === 2 ? 'active' : 'done'}
              className="calibration-step flex items-center gap-gutter-md"
            >
              <span className="calibration-dot w-2.5 h-2.5 rounded-full border shrink-0" aria-hidden="true" />
              <span className="font-mono text-mono-sm uppercase">
                02 · MAPPING SPEAKING CONTEXTS
              </span>
            </li>
            <li
              data-state={phase < 3 ? 'pending' : 'done'}
              className="calibration-step flex items-center gap-gutter-md"
            >
              <span className="calibration-dot w-2.5 h-2.5 rounded-full border shrink-0" aria-hidden="true" />
              <span className="font-mono text-mono-sm uppercase">
                03 · INITIALIZING LEARNER MEMORY
              </span>
            </li>
          </ul>
        </div>
      </div>

      {/* RIGHT PANEL */}
      <div className="lg:col-span-5 bg-light-surface-container-low px-gutter-xl md:px-gutter-2xl py-gutter-2xl md:py-section-sm flex flex-col justify-between gap-gutter-2xl">
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between gap-gutter-md">
            <span className="font-mono text-mono-md text-forest-green uppercase">
              YOUR PREFERENCES
            </span>
            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
              CLICK ANY TO EDIT
            </span>
          </div>

          <dl className="flex flex-col divide-y divide-light-outline-variant/70 border-t border-b border-light-outline-variant/70">
            {ONBOARDING_QUESTIONS.map((q, idx) => {
              const selected = answers[q.id] ?? [];
              const displayValue = selected.length > 0 ? selected.join(', ') : 'Not selected';
              return (
                <div
                  key={q.id}
                  className="py-gutter-sm flex items-baseline justify-between gap-gutter-md"
                >
                  <dt className="font-mono text-mono-sm uppercase text-light-on-surface-variant shrink-0">
                    {q.summaryLabel}
                  </dt>
                  <dd className="text-right">
                    <button
                      type="button"
                      onClick={() => onEditStep(idx)}
                      className="font-body text-body-md text-light-on-surface text-right hover:text-forest-green underline decoration-light-outline-variant/70 hover:decoration-acid-lime underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
                    >
                      {displayValue}
                    </button>
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-lg border-t border-light-outline-variant/70">
          <button
            id="completion-back-btn"
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center gap-gutter-xs rounded-full border border-light-outline-variant bg-transparent text-light-on-surface-variant px-gutter-lg py-gutter-md font-label text-label-lg transition-colors duration-state-change hover:text-light-on-surface hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              arrow_back
            </span>
            <span>Back</span>
          </button>

          <Link
            to="/assess"
            className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-acid-lime text-on-acid-lime px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-forest-green hover:text-on-forest-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface-container-low"
          >
            <span>Begin Assessment</span>
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        </div>
      </div>
    </motion.section>
  );
}
