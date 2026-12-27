import { forwardRef } from 'react';
import { Link } from 'react-router-dom';

export interface PageHeaderProps {
  onOpenMenu: () => void;
  isMenuOpen: boolean;
  sessionIndicator?: string;
  withBorder?: boolean;
}

export const PageHeader = forwardRef<HTMLButtonElement, PageHeaderProps>(
  ({ onOpenMenu, isMenuOpen, sessionIndicator, withBorder = false }, ref) => {
    return (
      <header
        className={`w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-lg flex items-center justify-between gap-gutter-md ${
          withBorder ? 'border-b border-light-outline-variant/60' : ''
        }`}
      >
        <Link
          to="/"
          className="font-mono text-mono-md uppercase tracking-widest text-light-on-surface flex items-center gap-gutter-sm transition-opacity duration-state-change hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
        >
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-forest-green" aria-hidden="true" />
          <span>VOXTRACE</span>
        </Link>

        <div className="flex items-center gap-gutter-md md:gap-gutter-lg">
          {sessionIndicator && (
            <span
              id="session-indicator"
              className="font-mono text-mono-sm uppercase tracking-wider text-light-on-surface-variant tabular-nums"
            >
              {sessionIndicator}
            </span>
          )}

          <button
            ref={ref}
            id="open-menu-btn"
            type="button"
            aria-expanded={isMenuOpen}
            aria-controls="nav-overlay"
            onClick={onOpenMenu}
            className="inline-flex items-center gap-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
          >
            <span>Menu</span>
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              add
            </span>
          </button>
        </div>
      </header>
    );
  }
);

PageHeader.displayName = 'PageHeader';
