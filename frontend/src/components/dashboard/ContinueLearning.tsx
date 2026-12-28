import { Link } from 'react-router-dom';
import type { ProgressSessionItem } from '../../services/progressService';

function formatRelativeDate(dateIso: string): string {
  const parts = dateIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateIso;
  const sessionDate = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round(
    (today.getTime() - sessionDate.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays <= 0) return 'PRACTICED TODAY';
  if (diffDays === 1) return 'PRACTICED YESTERDAY';
  return `PRACTICED ${diffDays} DAYS AGO`;
}

export interface ContinueLearningProps {
  latestSession: ProgressSessionItem | null;
  onOpenSessionResult: (session: ProgressSessionItem) => void;
}

export function ContinueLearning({
  latestSession,
  onOpenSessionResult,
}: ContinueLearningProps) {
  if (!latestSession) {
    return (
      <div className="lg:col-span-7 flex flex-col justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-sm">
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            CONTINUE LEARNING
          </span>
          <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance">
            No recent session available.
          </h2>
          <p className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            START A NEW READING SESSION TO RECORD YOUR FIRST ASSESSMENT
          </p>
        </div>

        <div>
          <Link
            to="/practice"
            className="inline-flex items-center gap-gutter-sm rounded-full border border-forest-green text-forest-green px-gutter-lg py-gutter-sm font-label text-label-lg transition-colors duration-state-change hover:bg-forest-green hover:text-on-forest-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
          >
            <span>Configure Practice</span>
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        </div>
      </div>
    );
  }

  const canReviewDetails = Boolean(latestSession.fullResult);

  return (
    <div className="lg:col-span-7 flex flex-col justify-between gap-gutter-lg">
      <div className="flex flex-col gap-gutter-sm">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
          CONTINUE LEARNING
        </span>
        <h2 className="font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance">
          {latestSession.title}
        </h2>
        <p className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums">
          {latestSession.language_label.toUpperCase()} ·{' '}
          {latestSession.difficulty.toUpperCase()} ·{' '}
          {formatRelativeDate(latestSession.date_iso)}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-gutter-md">
        {canReviewDetails ? (
          <button
            type="button"
            onClick={() => onOpenSessionResult(latestSession)}
            className="inline-flex items-center gap-gutter-sm rounded-full border border-forest-green text-forest-green px-gutter-lg py-gutter-sm font-label text-label-lg transition-colors duration-state-change hover:bg-forest-green hover:text-on-forest-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
          >
            <span>Review Results</span>
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        ) : (
          <Link
            to="/progress"
            className="inline-flex items-center gap-gutter-sm rounded-full border border-forest-green text-forest-green px-gutter-lg py-gutter-sm font-label text-label-lg transition-colors duration-state-change hover:bg-forest-green hover:text-on-forest-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
          >
            <span>View Summary in Progress</span>
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}
