import { motion } from 'motion/react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  id: string;
  labelId: string;
  layoutId: string;
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  compactPadding?: boolean;
}

export function SegmentedControl<T extends string>({
  id,
  labelId,
  layoutId,
  options,
  value,
  onChange,
  compactPadding = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      id={id}
      role="radiogroup"
      aria-labelledby={labelId}
      className="relative grid grid-flow-col auto-cols-fr rounded-full bg-light-surface-container border border-light-outline-variant p-gutter-xs"
    >
      {options.map((opt, idx) => {
        const isSelected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            data-value={opt.value}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                e.preventDefault();
                const next = options[(idx + 1) % options.length];
                onChange(next.value);
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                e.preventDefault();
                const prev = options[(idx - 1 + options.length) % options.length];
                onChange(prev.value);
              }
            }}
            className={`relative z-10 inline-flex items-center justify-center gap-gutter-xs rounded-full ${
              compactPadding ? 'px-gutter-sm md:px-gutter-md' : 'px-gutter-md'
            } py-gutter-sm min-w-0 font-label text-label-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
              isSelected ? 'text-forest-green' : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            {isSelected && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-light-surface-container-lowest border border-light-outline-variant/80 -z-10"
              />
            )}
            {isSelected && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green shrink-0"
                aria-hidden="true"
              />
            )}
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
