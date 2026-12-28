import { Link } from 'react-router-dom';
import type {
  RecurringMistakePattern,
  WeakWordItem,
} from '../../services/progressService';

export interface SuggestedPracticeProps {
  weakWords: WeakWordItem[];
  recurringPatterns: RecurringMistakePattern[];
}

export function SuggestedPractice({
  weakWords,
  recurringPatterns,
}: SuggestedPracticeProps) {
  let heading = 'Continue steady read-aloud practice.';
  let detail = 'Complete another passage to surface word-level pronunciation focus areas.';

  if (weakWords.length > 0) {
    const topWords = weakWords.slice(0, 3).map((w) => w.word).join(', ');
    heading = `Work on ${topWords}.`;
    detail = weakWords[0].detail_note;
  } else if (recurringPatterns.length > 0) {
    heading = recurringPatterns[0].headline;
    detail = recurringPatterns[0].detail;
  }

  return (
    <div className="lg:col-span-5 flex flex-col justify-between gap-gutter-lg border-t lg:border-t-0 lg:border-l border-light-outline-variant pt-gutter-lg lg:pt-0 lg:pl-gutter-2xl">
      <div className="flex flex-col gap-gutter-sm">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant inline-flex items-center gap-gutter-xs">
          <span
            className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green"
            aria-hidden="true"
          />
          <span>SUGGESTED NEXT PRACTICE</span>
        </span>
        <h2 className="font-headline text-headline-sm text-forest-green text-balance">
          {heading}
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
          {detail}
        </p>
      </div>

      <div>
        <Link
          to="/practice"
          className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-forest-green border-b border-forest-green pb-0.5 transition-opacity duration-state-change hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
        >
          <span>Start targeted session</span>
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            arrow_forward
          </span>
        </Link>
      </div>
    </div>
  );
}
