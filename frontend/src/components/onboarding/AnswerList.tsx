export interface AnswerListProps {
  eyebrow: string;
  questionTitle: string;
  options: readonly string[];
  selectedValues: readonly string[];
  selectionMode: 'single' | 'multiple';
  onSelect: (option: string) => void;
}

export function AnswerList({
  eyebrow,
  questionTitle,
  options,
  selectedValues,
  selectionMode,
  onSelect,
}: AnswerListProps) {
  const isDense = options.length > 7;

  return (
    <div className="lg:col-span-7 bg-light-surface-container-lowest px-gutter-xl md:px-gutter-2xl py-gutter-2xl md:py-section-sm flex flex-col justify-center border-b lg:border-b-0 lg:border-r border-light-outline-variant">
      <div className="flex flex-col gap-gutter-lg">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
          {eyebrow}
        </span>

        <div
          id="answer-list"
          role={selectionMode === 'single' ? 'radiogroup' : 'group'}
          aria-label={questionTitle}
          className="flex flex-col items-start gap-gutter-sm md:gap-gutter-md pr-gutter-sm w-full min-w-0"
        >
          {options.map((option) => {
            const isSelected = selectedValues.includes(option);
            return (
              <button
                key={option}
                type="button"
                role={selectionMode === 'single' ? 'radio' : 'checkbox'}
                aria-checked={isSelected}
                data-value={option}
                onClick={() => onSelect(option)}
                className="answer-option group inline-flex items-center gap-gutter-md text-left py-gutter-xs min-w-0 max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
              >
                <span
                  className="answer-dot w-2.5 h-2.5 rounded-full bg-acid-lime border border-forest-green shrink-0"
                  aria-hidden="true"
                />
                <span
                  className={`font-display min-w-0 break-words ${
                    isDense
                      ? 'text-headline-lg-mobile md:text-headline-lg'
                      : 'text-headline-lg-mobile md:text-display-lg'
                  }`}
                >
                  {option}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
