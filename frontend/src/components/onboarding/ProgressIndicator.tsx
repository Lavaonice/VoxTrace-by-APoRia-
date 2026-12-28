export interface ProgressIndicatorProps {
  stepIndex: number;
  totalSteps: number;
  summaryText: string;
}

export function ProgressIndicator({
  stepIndex,
  totalSteps,
  summaryText,
}: ProgressIndicatorProps) {
  const stepNumber = stepIndex + 1;
  const pct = (stepNumber / totalSteps) * 100;

  return (
    <div className="flex flex-col gap-gutter-md">
      <div className="flex items-center justify-between gap-gutter-md">
        <span className="font-mono text-mono-md text-forest-green tabular-nums">
          {String(stepNumber).padStart(2, '0')} / {String(totalSteps).padStart(2, '0')}
        </span>
        <span
          id="selected-summary"
          className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums text-right"
        >
          {summaryText}
        </span>
      </div>

      <div
        className="w-full h-px bg-light-outline-variant overflow-hidden"
        role="progressbar"
        aria-valuenow={stepNumber}
        aria-valuemin={1}
        aria-valuemax={totalSteps}
        aria-label={`Onboarding progress: step ${stepNumber} of ${totalSteps}`}
      >
        <div
          className="h-full bg-forest-green transition-[width] duration-300 ease-out"
          style={{ width: `${pct.toFixed(4)}%` }}
        />
      </div>
    </div>
  );
}
