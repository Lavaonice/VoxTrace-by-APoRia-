import { useEffect, useState } from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
} from 'motion/react';
import { Link } from 'react-router-dom';

function MetricNumber({
  value,
  highlight = false,
}: {
  value: number | null;
  highlight?: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const target = value === null ? 0 : Math.max(0, Math.min(100, Math.round(value)));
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

export interface LearningOverviewProps {
  pronunciation: number | null;
  accuracy: number | null;
  completeness: number | null;
}

export function LearningOverview({
  pronunciation,
  accuracy,
  completeness,
}: LearningOverviewProps) {
  const metrics = [
    { label: 'Pronunciation', value: pronunciation, highlight: true },
    { label: 'Accuracy', value: accuracy, highlight: false },
    { label: 'Completeness', value: completeness, highlight: false },
  ];

  return (
    <motion.section
      aria-labelledby="overview-heading"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.52, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col gap-gutter-lg pb-gutter-2xl border-b border-light-outline-variant"
    >
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <h2 id="overview-heading" className="font-headline text-headline-md text-forest-green">
          Your learning overview
        </h2>
        <Link
          to="/progress"
          className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface-variant hover:text-forest-green border-b border-light-outline-variant hover:border-forest-green pb-0.5 transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
        >
          <span>View Progress</span>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            arrow_forward
          </span>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-xl md:gap-gutter-2xl pt-gutter-xs">
        {metrics.map((m, idx) => {
          const pct = m.value === null ? 0 : Math.max(0, Math.min(100, Math.round(m.value)));
          return (
            <div
              key={m.label}
              className={`flex flex-col gap-gutter-sm ${
                idx < metrics.length - 1
                  ? 'md:border-r md:border-light-outline-variant md:pr-gutter-2xl'
                  : ''
              }`}
            >
              <div className="flex items-baseline justify-between gap-gutter-md">
                <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                  {m.label}
                </span>
                <MetricNumber value={m.value} highlight={m.highlight} />
              </div>
              <div
                className="w-full h-0.5 rounded-full bg-light-surface-variant overflow-hidden"
                aria-hidden="true"
              >
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full rounded-full bg-forest-green"
                />
              </div>
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}
