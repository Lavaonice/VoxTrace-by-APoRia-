import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface OnboardingLayoutProps {
  headerStatus: string;
  children: ReactNode;
}

export function OnboardingLayout({ headerStatus, children }: OnboardingLayoutProps) {
  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-light-surface text-light-on-surface font-body antialiased selection:bg-acid-lime selection:text-on-acid-lime overflow-x-hidden">
      <header className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-lg flex items-center justify-between border-b border-light-outline-variant/60">
        <Link
          to="/"
          className="inline-flex items-center gap-gutter-sm font-mono text-mono-md uppercase tracking-widest text-light-on-surface transition-opacity duration-state-change hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green rounded-sm"
        >
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-forest-green" aria-hidden="true" />
          <span>VOXTRACE</span>
        </Link>

        <div className="flex items-center gap-gutter-lg">
          <span
            id="onboarding-header-status"
            className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums"
          >
            {headerStatus}
          </span>
        </div>
      </header>

      <main className="section-stack-viewport flex-1 flex items-center justify-center w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-xl md:py-section-sm">
        <div className="relative w-full">{children}</div>
      </main>

      <footer className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin py-gutter-lg flex items-center justify-between border-t border-light-outline-variant/60">
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
          VOXTRACE · PERSONALIZED ONBOARDING
        </span>
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">© 2026 VOXTRACE</span>
      </footer>
    </div>
  );
}
