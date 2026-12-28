import { forwardRef } from 'react';
import { Link } from 'react-router-dom';

export interface DashboardHeaderProps {
  onOpenMenu: () => void;
  isMenuOpen: boolean;
  devModeOverride: 'auto' | 'returning' | 'first-time';
  onDevModeChange: (mode: 'auto' | 'returning' | 'first-time') => void;
  isFirstTimeView: boolean;
}

export const DashboardHeader = forwardRef<HTMLButtonElement, DashboardHeaderProps>(
  (
    { onOpenMenu, isMenuOpen, devModeOverride, onDevModeChange, isFirstTimeView },
    ref
  ) => {
    return (
      <header className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-sm md:py-gutter-md flex items-center justify-between gap-gutter-md border-b border-light-outline-variant/60">
        <Link
          to="/"
          className="font-mono text-mono-md uppercase tracking-widest text-light-on-surface flex items-center gap-gutter-sm transition-opacity duration-state-change hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
        >
          <span
            className="inline-block w-2.5 h-2.5 rounded-full bg-forest-green"
            aria-hidden="true"
          />
          <span>VOXTRACE</span>
        </Link>

        <div className="flex items-center gap-gutter-md md:gap-gutter-lg">
          {import.meta.env.DEV && (
            <div
              role="group"
              aria-label="Development preview dashboard state"
              className="hidden sm:inline-flex items-center gap-gutter-xs rounded-full border border-light-outline-variant/80 p-0.5"
            >
              <button
                id="mode-returning-btn"
                type="button"
                aria-pressed={
                  devModeOverride === 'returning' ||
                  (devModeOverride === 'auto' && !isFirstTimeView)
                }
                onClick={() => onDevModeChange('returning')}
                className={`rounded-full px-gutter-sm py-0.5 font-mono text-mono-sm uppercase transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
                  !isFirstTimeView
                    ? 'bg-forest-green text-on-forest-green'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span>Returning</span>
              </button>
              <button
                id="mode-firsttime-btn"
                type="button"
                aria-pressed={
                  devModeOverride === 'first-time' ||
                  (devModeOverride === 'auto' && isFirstTimeView)
                }
                onClick={() => onDevModeChange('first-time')}
                className={`rounded-full px-gutter-sm py-0.5 font-mono text-mono-sm uppercase transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
                  isFirstTimeView
                    ? 'bg-forest-green text-on-forest-green'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span>First-Time</span>
              </button>
            </div>
          )}

          <button
            ref={ref}
            id="open-menu-btn"
            type="button"
            aria-expanded={isMenuOpen}
            aria-controls="nav-overlay"
            onClick={onOpenMenu}
            className="inline-flex items-center gap-gutter-xs rounded-full border border-light-outline-variant bg-transparent px-gutter-md py-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
          >
            <span>MENU</span>
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              add
            </span>
          </button>
        </div>
      </header>
    );
  }
);

DashboardHeader.displayName = 'DashboardHeader';
