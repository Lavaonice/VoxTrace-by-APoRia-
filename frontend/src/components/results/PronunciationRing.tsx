import { useEffect, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';

const RADIUS = 94;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export interface PronunciationRingProps {
  score: number | null;
}

export function PronunciationRing({ score }: PronunciationRingProps) {
  const prefersReducedMotion = useReducedMotion();
  const targetScore = score === null ? 0 : Math.max(0, Math.min(100, Math.round(score)));

  const progress = useMotionValue(prefersReducedMotion ? targetScore : 0);
  const strokeDashoffset = useTransform(
    progress,
    (val) => CIRCUMFERENCE * (1 - val / 100)
  );
  const [displayNumber, setDisplayNumber] = useState(
    prefersReducedMotion ? targetScore : 0
  );

  useEffect(() => {
    if (score === null) {
      progress.set(0);
      setDisplayNumber(0);
      return;
    }

    if (prefersReducedMotion) {
      progress.set(targetScore);
      setDisplayNumber(targetScore);
      return;
    }

    progress.set(0);
    setDisplayNumber(0);

    const unsubscribe = progress.on('change', (latest) => {
      setDisplayNumber(Math.round(latest));
    });

    const controls = animate(progress, targetScore, {
      duration: 1.75,
      ease: [0.22, 1, 0.36, 1],
      onComplete: () => {
        setDisplayNumber(targetScore);
      },
    });

    return () => {
      unsubscribe();
      controls.stop();
    };
  }, [score, targetScore, prefersReducedMotion, progress]);

  return (
    <div
      className="relative flex items-center justify-center w-60 h-60 md:w-64 md:h-64"
      role="img"
      aria-label={
        score === null
          ? 'Pronunciation score unavailable'
          : `Pronunciation score ${targetScore} percent`
      }
    >
      <svg viewBox="0 0 220 220" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle
          cx="110"
          cy="110"
          r={RADIUS}
          fill="none"
          className="stroke-light-surface-variant"
          strokeWidth="11"
        />
        <motion.circle
          id="pronunciation-ring"
          cx="110"
          cy="110"
          r={RADIUS}
          fill="none"
          className="stroke-forest-green"
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          style={{ strokeDashoffset }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center gap-gutter-xs">
        <div className="flex items-center justify-center">
          <span
            id="pronunciation-number"
            className="font-display text-display-xl-mobile md:text-display-xl text-forest-green tabular-nums"
          >
            {score === null ? '--' : displayNumber}
          </span>
          {score !== null && (
            <span className="font-headline text-headline-sm text-light-on-surface-variant tabular-nums">
              %
            </span>
          )}
        </div>
        <span className="font-mono text-mono-sm uppercase tracking-wider text-light-on-surface-variant">
          PRONUNCIATION
        </span>
      </div>
    </div>
  );
}
