import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import type { ProgressSessionItem } from '../../services/progressService';

function formatDisplayDate(dateIso: string): string {
  const parts = dateIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateIso.toUpperCase();
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d
    .toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
    .toUpperCase();
}

export interface RecentActivityProps {
  sessions: ProgressSessionItem[];
  onOpenSessionResult: (session: ProgressSessionItem) => void;
}

export function RecentActivity({
  sessions,
  onOpenSessionResult,
}: RecentActivityProps) {
  const visibleSessions = sessions.slice(0, 3);

  return (
    <motion.section
      aria-labelledby="activity-heading"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.52, delay: 0.44, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col gap-gutter-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <h2 id="activity-heading" className="font-headline text-headline-md text-forest-green">
          Recent activity
        </h2>
        <Link
          to="/progress"
          className="inline-flex items-center gap-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface-variant hover:text-forest-green border-b border-light-outline-variant hover:border-forest-green pb-0.5 transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
        >
          <span>View all</span>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            arrow_forward
          </span>
        </Link>
      </div>

      {visibleSessions.length > 0 ? (
        <ul className="flex flex-col border-t border-light-outline-variant">
          {visibleSessions.map((session, idx) => {
            const hasFullDetails = Boolean(session.fullResult);
            const rowInner = (
              <div className="grid grid-cols-1 md:grid-cols-12 items-baseline md:items-center gap-gutter-sm md:gap-gutter-md py-gutter-md px-gutter-sm -mx-gutter-sm rounded-sm transition-colors duration-state-change group-hover:bg-light-surface-container-low">
                <div className="md:col-span-5 flex flex-col gap-0.5 min-w-0">
                  <span className="font-title text-title-lg text-light-on-surface group-hover:text-forest-green transition-colors duration-state-change truncate">
                    {session.title}
                  </span>
                  <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    {session.language_label.toUpperCase()} · {session.difficulty.toUpperCase()}
                    {!hasFullDetails ? ' · SUMMARY ONLY' : ''}
                  </span>
                </div>
                <span className="md:col-span-2 font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums">
                  {formatDisplayDate(session.date_iso)}
                </span>
                <div className="md:col-span-4 flex flex-wrap items-center gap-gutter-md font-mono text-mono-sm uppercase text-light-on-surface tabular-nums">
                  <span>
                    P{' '}
                    <strong className="font-medium text-forest-green">
                      {session.pronunciation !== null ? `${session.pronunciation}%` : '--'}
                    </strong>
                  </span>
                  <span>
                    A{' '}
                    <strong className="font-medium">
                      {session.accuracy !== null ? `${session.accuracy}%` : '--'}
                    </strong>
                  </span>
                  <span>
                    C{' '}
                    <strong className="font-medium">
                      {session.completeness !== null ? `${session.completeness}%` : '--'}
                    </strong>
                  </span>
                </div>
                <span
                  className="md:col-span-1 flex md:justify-end text-light-on-surface-variant group-hover:text-forest-green transition-colors duration-state-change"
                  aria-hidden="true"
                >
                  {hasFullDetails && (
                    <span className="material-symbols-outlined text-title-lg">arrow_forward</span>
                  )}
                </span>
              </div>
            );

            return (
              <motion.li
                key={session.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.4,
                  delay: 0.26 + idx * 0.07,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="border-b border-light-outline-variant"
              >
                {hasFullDetails ? (
                  <button
                    type="button"
                    onClick={() => onOpenSessionResult(session)}
                    className="group w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
                  >
                    {rowInner}
                  </button>
                ) : (
                  <div
                    title="Full word-level result is unavailable for server-only historical summaries"
                    className="group opacity-90"
                  >
                    {rowInner}
                  </div>
                )}
              </motion.li>
            );
          })}
        </ul>
      ) : (
        <p className="font-body text-body-md text-light-on-surface-variant border-t border-light-outline-variant pt-gutter-md">
          No completed assessments recorded yet.
        </p>
      )}
    </motion.section>
  );
}
