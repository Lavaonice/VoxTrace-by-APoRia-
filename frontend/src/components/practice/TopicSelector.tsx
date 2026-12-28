import { motion } from 'motion/react';

export interface TopicSelectorProps {
  topics: ReadonlyArray<string>;
  selectedTopic: string | null;
  onToggleTopic: (topic: string) => void;
}

export function TopicSelector({
  topics,
  selectedTopic,
  onToggleTopic,
}: TopicSelectorProps) {
  return (
    <div className="flex flex-col gap-gutter-sm">
      <div className="flex items-center justify-between gap-gutter-md">
        <span
          id="topic-label"
          className="font-mono text-mono-sm uppercase text-light-on-surface-variant"
        >
          CHOOSE A TOPIC <span className="text-light-outline">(OPTIONAL)</span>
        </span>
        {selectedTopic && (
          <button
            type="button"
            onClick={() => onToggleTopic(selectedTopic)}
            className="font-mono text-mono-sm uppercase text-light-on-surface-variant hover:text-forest-green underline underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
          >
            Clear
          </button>
        )}
      </div>

      <div
        id="topic-list"
        role="radiogroup"
        aria-labelledby="topic-label"
        className="flex flex-wrap items-center gap-gutter-sm"
      >
        {topics.map((topic) => {
          const isSelected = selectedTopic === topic;
          return (
            <motion.button
              key={topic}
              type="button"
              role="radio"
              aria-checked={isSelected}
              data-value={topic}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => onToggleTopic(topic)}
              className={`inline-flex items-center gap-gutter-xs rounded-full border px-gutter-md py-gutter-sm font-label text-label-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
                isSelected
                  ? 'border-forest-green bg-light-surface-container-lowest text-forest-green'
                  : 'border-light-outline-variant bg-transparent text-light-on-surface-variant hover:border-forest-green/60 hover:text-light-on-surface'
              }`}
            >
              {isSelected && (
                <motion.span
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="w-1.5 h-1.5 rounded-full bg-acid-lime border border-forest-green shrink-0"
                  aria-hidden="true"
                />
              )}
              <span>{topic}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
