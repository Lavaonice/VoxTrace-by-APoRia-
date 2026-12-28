import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export interface LanguageOption {
  locale: string;
  label: string;
  experimental?: boolean;
}

export interface LanguageDropdownProps {
  options: ReadonlyArray<LanguageOption>;
  selectedLocale: string;
  onSelect: (locale: string) => void;
}

export function LanguageDropdown({
  options,
  selectedLocale,
  onSelect,
}: LanguageDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  const selectedOption =
    options.find((opt) => opt.locale === selectedLocale) ?? options[0];

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="md:col-span-5 flex flex-col gap-gutter-sm relative">
      <label
        id="language-label"
        className="font-mono text-mono-sm uppercase text-light-on-surface-variant"
      >
        TARGET LANGUAGE
      </label>

      <div className="relative">
        <button
          ref={buttonRef}
          id="language-dropdown-btn"
          type="button"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-labelledby="language-label language-selected-text"
          onClick={() => setIsOpen((prev) => !prev)}
          className="w-full flex items-center justify-between gap-gutter-md rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg py-gutter-sm md:py-gutter-md text-left transition-colors duration-state-change hover:border-forest-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
        >
          <span className="inline-flex items-center gap-gutter-sm min-w-0">
            <span
              className="w-2 h-2 rounded-full bg-acid-lime border border-forest-green shrink-0"
              aria-hidden="true"
            />
            <span
              id="language-selected-text"
              className="font-body text-body-md text-forest-green truncate"
            >
              {selectedOption?.label ?? selectedLocale}
            </span>
          </span>
          <motion.span
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="material-symbols-outlined text-title-lg text-light-on-surface-variant shrink-0"
            aria-hidden="true"
          >
            expand_more
          </motion.span>
        </button>

        <AnimatePresence>
          {isOpen && (
            <motion.ul
              id="language-dropdown-menu"
              role="listbox"
              aria-labelledby="language-label"
              initial={{ opacity: 0, y: -6, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.99 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="absolute left-0 right-0 top-full mt-gutter-xs z-30 max-h-64 overflow-y-auto rounded-md border border-light-outline-variant bg-light-surface-container-lowest py-gutter-xs shadow-sm"
            >
              {options.map((opt) => {
                const isSelected = opt.locale === selectedLocale;
                return (
                  <li
                    key={opt.locale}
                    role="option"
                    aria-selected={isSelected}
                    tabIndex={0}
                    onClick={() => {
                      onSelect(opt.locale);
                      setIsOpen(false);
                      buttonRef.current?.focus();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelect(opt.locale);
                        setIsOpen(false);
                        buttonRef.current?.focus();
                      }
                    }}
                    className={`flex items-center justify-between gap-gutter-sm px-gutter-lg py-gutter-sm cursor-pointer font-body text-body-md transition-colors hover:bg-light-surface-container focus-visible:outline-none focus-visible:bg-light-surface-container ${
                      isSelected
                        ? 'bg-light-surface-container-low text-forest-green'
                        : 'text-light-on-surface'
                    }`}
                  >
                    <span className="truncate">
                      {opt.label}
                      {opt.experimental ? ' (Experimental)' : ''}
                    </span>
                    <span
                      className={`material-symbols-outlined text-body-md text-forest-green shrink-0 ${
                        isSelected ? 'opacity-100' : 'opacity-0'
                      }`}
                      aria-hidden="true"
                    >
                      check
                    </span>
                  </li>
                );
              })}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
