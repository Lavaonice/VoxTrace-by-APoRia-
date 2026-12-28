import { forwardRef } from 'react';
import { Link } from 'react-router-dom';

export interface AiCoachHeaderProps {
  isHistoryOpen: boolean;
  onToggleHistory: () => void;
  isProfileOpen: boolean;
  onToggleProfile: () => void;
  isMenuOpen: boolean;
  onOpenMenu: () => void;
  backendReachable: boolean;
  pendingObservationsCount: number;
  devModeOverride: 'auto' | 'returning' | 'first-time';
  onDevModeChange: (mode: 'auto' | 'returning' | 'first-time') => void;
  isFirstTimeView: boolean;
}

export const AiCoachHeader = forwardRef<HTMLButtonElement, AiCoachHeaderProps>(
  (
    {
      isHistoryOpen,
      onToggleHistory,
      isProfileOpen,
      onToggleProfile,
      isMenuOpen,
      onOpenMenu,
      backendReachable,
      pendingObservationsCount,
      devModeOverride,
      onDevModeChange,
      isFirstTimeView,
    },
    menuBtnRef
  ) => {
    return (
      <header className="sticky top-0 z-30 w-full bg-light-surface border-b border-light-outline-variant/60">
        <div className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-sm flex items-center justify-between gap-gutter-sm">
          {/* Left: History Toggle + Brand + AI Coach & UMA Identity */}
          <div className="flex items-center gap-gutter-sm md:gap-gutter-md min-w-0">
            <button
              id="history-toggle-btn"
              type="button"
              aria-expanded={isHistoryOpen}
              aria-controls="history-drawer"
              aria-label="Toggle conversation history"
              onClick={onToggleHistory}
              className={`inline-flex items-center justify-center w-9 h-9 rounded-full border transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green shrink-0 ${
                isHistoryOpen
                  ? 'border-forest-green bg-forest-green text-on-forest-green'
                  : 'border-light-outline-variant bg-transparent text-light-on-surface hover:bg-light-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                history
              </span>
            </button>

            <Link
              to="/dashboard"
              className="font-mono text-mono-md uppercase tracking-widest text-light-on-surface flex items-center gap-gutter-xs hover:opacity-75 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm shrink-0"
            >
              <span className="inline-block w-2 h-2 rounded-full bg-forest-green" aria-hidden="true" />
              <span>VOXTRACE</span>
            </Link>

            <span className="hidden sm:inline-block text-light-outline-variant" aria-hidden="true">
              /
            </span>

            <div className="hidden sm:flex items-center gap-gutter-sm min-w-0">
              <span className="font-mono text-mono-sm uppercase text-forest-green whitespace-nowrap">
                AI Coach
              </span>
              <span
                title={
                  backendReachable
                    ? 'Connected to backend UMA memory & feedback services'
                    : 'Backend offline — running with local fallback storage'
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-0.5 whitespace-nowrap"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    backendReachable
                      ? 'bg-acid-lime border border-forest-green'
                      : 'bg-light-outline-variant border border-light-outline'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                  {backendReachable ? 'UMA · Ready' : 'UMA · Local'}
                </span>
              </span>
            </div>
          </div>

          {/* Right: DEV Preview Toggle + Voice Placeholder + Learning Profile + Menu */}
          <div className="flex items-center gap-gutter-xs md:gap-gutter-sm shrink-0">
            {import.meta.env.DEV && (
              <div
                className="hidden lg:inline-flex items-center rounded-full border border-light-outline-variant bg-light-surface-container-low p-0.5"
                role="group"
                aria-label="Development preview learner state"
              >
                <button
                  id="state-returning-btn"
                  type="button"
                  aria-pressed={
                    devModeOverride === 'returning' ||
                    (devModeOverride === 'auto' && !isFirstTimeView)
                  }
                  onClick={() => onDevModeChange('returning')}
                  className={`rounded-full px-gutter-sm py-1 font-mono text-mono-sm uppercase transition-colors ${
                    !isFirstTimeView
                      ? 'bg-forest-green text-on-forest-green'
                      : 'bg-transparent text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  Returning
                </button>
                <button
                  id="state-first-time-btn"
                  type="button"
                  aria-pressed={
                    devModeOverride === 'first-time' ||
                    (devModeOverride === 'auto' && isFirstTimeView)
                  }
                  onClick={() => onDevModeChange('first-time')}
                  className={`rounded-full px-gutter-sm py-1 font-mono text-mono-sm uppercase transition-colors ${
                    isFirstTimeView
                      ? 'bg-forest-green text-on-forest-green'
                      : 'bg-transparent text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  First-Time
                </button>
              </div>
            )}

            <button
              type="button"
              aria-disabled="true"
              title="Voice coaching is coming soon"
              className="hidden md:inline-flex items-center gap-gutter-xs rounded-full border border-light-outline-variant/70 bg-light-surface-container-low/60 px-gutter-sm py-gutter-xs font-mono text-mono-sm uppercase text-light-outline cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                mic_off
              </span>
              <span>Voice · Soon</span>
            </button>

            <button
              id="profile-toggle-btn"
              type="button"
              aria-expanded={isProfileOpen}
              aria-controls="profile-drawer"
              onClick={onToggleProfile}
              className={`inline-flex items-center gap-gutter-xs rounded-full border px-gutter-sm md:px-gutter-md py-gutter-xs font-mono text-mono-sm uppercase transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
                isProfileOpen
                  ? 'border-forest-green bg-light-surface-container text-forest-green'
                  : 'border-light-outline-variant bg-transparent text-light-on-surface hover:border-forest-green hover:bg-light-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-body-md text-forest-green" aria-hidden="true">
                tune
              </span>
              <span className="hidden sm:inline">Learning Profile</span>
              {pendingObservationsCount > 0 && (
                <span
                  aria-label={`${pendingObservationsCount} pending UMA observations`}
                  className="inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-full bg-acid-lime text-on-acid-lime text-[11px] font-medium px-1 tabular-nums"
                >
                  {pendingObservationsCount}
                </span>
              )}
            </button>

            <button
              ref={menuBtnRef}
              id="open-menu-btn"
              type="button"
              aria-expanded={isMenuOpen}
              aria-controls="nav-overlay"
              onClick={onOpenMenu}
              className="inline-flex items-center gap-gutter-xs rounded-full border border-light-outline-variant bg-transparent px-gutter-sm md:px-gutter-md py-gutter-xs font-mono text-mono-sm uppercase text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
            >
              <span>MENU</span>
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                add
              </span>
            </button>
          </div>
        </div>
      </header>
    );
  }
);

AiCoachHeader.displayName = 'AiCoachHeader';
