export interface NavigationControlsProps {
  canGoBack: boolean;
  canGoNext: boolean;
  onBack: () => void;
  onNext: () => void;
}

export function NavigationControls({
  canGoBack,
  canGoNext,
  onBack,
  onNext,
}: NavigationControlsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-lg border-t border-light-outline-variant/70">
      <button
        id="back-btn"
        type="button"
        disabled={!canGoBack}
        aria-disabled={!canGoBack}
        onClick={onBack}
        className={`inline-flex items-center justify-center gap-gutter-xs rounded-full border border-light-outline-variant bg-transparent text-light-on-surface-variant px-gutter-lg py-gutter-md font-label text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
          canGoBack
            ? 'hover:text-light-on-surface hover:bg-light-surface-container'
            : 'opacity-40 cursor-not-allowed'
        }`}
      >
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          arrow_back
        </span>
        <span>Back</span>
      </button>

      <button
        id="next-btn"
        type="button"
        disabled={!canGoNext}
        aria-disabled={!canGoNext}
        onClick={onNext}
        className={`inline-flex items-center justify-center gap-gutter-sm rounded-full px-gutter-xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface-container-low ${
          canGoNext
            ? 'bg-acid-lime text-on-acid-lime hover:bg-forest-green hover:text-on-forest-green'
            : 'border border-light-outline-variant bg-light-surface-container text-light-on-surface-variant cursor-not-allowed'
        }`}
      >
        <span>Next</span>
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          arrow_forward
        </span>
      </button>
    </div>
  );
}
