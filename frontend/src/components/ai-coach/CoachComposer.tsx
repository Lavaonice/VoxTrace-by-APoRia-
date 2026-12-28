import { FormEvent, KeyboardEvent, useEffect, useRef } from 'react';
import type { CoachStarter } from '../../types/aiCoach';

export interface CoachComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  starters: CoachStarter[];
  isSending: boolean;
  latestReportTitle: string | null;
  onAttachLatestReport: () => void;
  hasLinkedFeedback: boolean;
}

export function CoachComposer({
  value,
  onChange,
  onSend,
  starters,
  isSending,
  latestReportTitle,
  onAttachLatestReport,
  hasLinkedFeedback,
}: CoachComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [value]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || isSending) return;
    onSend(trimmed);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const trimmed = value.trim();
      if (!trimmed || isSending) return;
      onSend(trimmed);
    }
  };

  const handleAttach = () => {
    onAttachLatestReport();
    textareaRef.current?.focus();
  };

  return (
    <div className="w-full max-w-[740px] mx-auto pt-gutter-lg flex flex-col gap-gutter-sm sticky bottom-0 bg-light-surface pb-gutter-sm">
      {starters.length > 0 && (
        <div
          id="coach-starters"
          className="flex items-center gap-gutter-xs overflow-x-auto no-scrollbar md:flex-wrap"
        >
          {starters.map((starter) => (
            <button
              key={starter.id}
              type="button"
              disabled={isSending}
              onClick={() => onSend(starter.prompt)}
              className="coach-starter-btn shrink-0 rounded-full border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-1.5 font-body text-body-md text-light-on-surface hover:border-forest-green hover:bg-light-surface-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green disabled:opacity-50"
            >
              {starter.label}
            </button>
          ))}
        </div>
      )}

      <form
        id="coach-composer"
        onSubmit={handleSubmit}
        className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm flex flex-col gap-gutter-xs focus-within:border-forest-green transition-colors"
      >
        <label htmlFor="coach-input" className="sr-only">
          Ask UMA anything about your speaking
        </label>
        <textarea
          ref={textareaRef}
          id="coach-input"
          rows={1}
          value={value}
          disabled={isSending}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask UMA anything about your speaking, or share a preference (e.g. 'Explain in Spanish', 'Focus on pronunciation for 7 days')..."
          className="w-full resize-none border-0 bg-transparent p-0 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0 focus:outline-none leading-relaxed disabled:opacity-60"
        />

        <div className="flex items-center justify-between gap-gutter-sm pt-1">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              id="attach-assessment-btn"
              type="button"
              disabled={!latestReportTitle || isSending}
              title={
                latestReportTitle
                  ? `Reference "${latestReportTitle}"`
                  : 'Complete a speaking assessment first to reference a report'
              }
              onClick={handleAttach}
              className="inline-flex items-center gap-1 rounded-full border border-light-outline-variant/80 bg-light-surface-container-low px-gutter-sm py-1 font-mono text-mono-sm uppercase text-light-on-surface-variant hover:border-forest-green hover:text-forest-green transition-colors disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                add
              </span>
              <span className="truncate max-w-[200px]">
                {latestReportTitle ? 'Reference latest report' : 'No report yet'}
              </span>
            </button>

            <span className="hidden sm:inline font-mono text-[11px] uppercase text-light-outline truncate">
              {hasLinkedFeedback
                ? 'Memory replies → Live UMA · Chat → Demo'
                : 'Chat → Local Demo Preview'}
            </span>
          </div>

          <div className="flex items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              aria-disabled="true"
              title="Voice mode coming soon"
              className="inline-flex items-center gap-1 rounded-full border border-transparent px-gutter-sm py-1 font-mono text-mono-sm uppercase text-light-outline cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                graphic_eq
              </span>
              <span className="hidden sm:inline">Voice soon</span>
            </button>

            <button
              id="coach-send-btn"
              type="submit"
              disabled={!value.trim() || isSending}
              aria-label="Send message"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-forest-green text-on-forest-green hover:bg-light-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface-container-lowest"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                {isSending ? 'hourglass_top' : 'arrow_upward'}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
