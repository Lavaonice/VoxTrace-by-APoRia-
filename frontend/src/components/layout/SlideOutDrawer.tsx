import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export interface SlideOutDrawerProps {
  isOpen: boolean;
  onClose: (restoreFocus?: boolean) => void;
  contextLabel?: string;
  contextValue?: string;
  contextDescription?: string;
  primaryCtaLabel?: string;
  primaryCtaTo?: string;
  onPrimaryCtaClick?: () => void;
  secondaryCtaLabel?: string;
  secondaryCtaTo?: string;
  onSectionClick?: (sectionId: string) => void;
}

const LANDING_NAV_ITEMS = [
  { index: '01', label: 'Language Globe', section: 'hero', to: '/#hero' },
  { index: '02', label: 'Speech Intelligence', section: 'introduction', to: '/#introduction' },
  { index: '03', label: 'Capabilities', section: 'features', to: '/#features' },
  { index: '04', label: 'How It Works', section: 'how-it-works', to: '/#how-it-works' },
];

interface AppNavItem {
  index: string;
  label: string;
  to: string | null;
  badge?: string;
}

const APP_NAV_ITEMS: readonly AppNavItem[] = [
  { index: '01', label: 'Dashboard', to: '/dashboard' },
  { index: '02', label: 'Practice', to: '/practice' },
  { index: '03', label: 'AI Coach', to: '/ai-coach' },
  { index: '04', label: 'Progress', to: '/progress' },
  { index: '05', label: 'Settings', to: null, badge: 'SOON' },
];

export function SlideOutDrawer({
  isOpen,
  onClose,
  contextLabel = 'Active Practice Language',
  contextValue = 'English',
  contextDescription = 'Begin with a curated reading passage and receive phoneme-level acoustic assessment with persistent AI memory.',
  primaryCtaLabel,
  primaryCtaTo,
  onPrimaryCtaClick,
  secondaryCtaLabel,
  secondaryCtaTo,
  onSectionClick,
}: SlideOutDrawerProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, signOut } = useAuth();
  const [rendered, setRendered] = useState(isOpen);
  const [openClass, setOpenClass] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setRendered(true);
      document.body.style.overflow = 'hidden';
      const raf = requestAnimationFrame(() => {
        setOpenClass(true);
      });
      const focusTimer = setTimeout(() => {
        closeBtnRef.current?.focus();
      }, 60);
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(focusTimer);
      };
    } else {
      setOpenClass(false);
      document.body.style.overflow = '';
      const hideTimer = setTimeout(() => {
        setRendered(false);
      }, 880);
      return () => clearTimeout(hideTimer);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose(true);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const isLandingNav = Boolean(onSectionClick);

  const isActiveRoute = (to: string | null) => {
    if (!to) return false;
    if (
      to === '/practice' &&
      (location.pathname === '/practice' ||
        location.pathname === '/assess' ||
        location.pathname === '/results')
    ) {
      return true;
    }
    return location.pathname === to;
  };

  return (
    <div
      id="nav-overlay"
      hidden={!rendered}
      aria-hidden={!isOpen}
      role="dialog"
      aria-modal="true"
      aria-label="Site navigation"
      className={`fixed inset-0 z-50 bg-forest-green text-on-forest-green flex flex-col justify-between px-page-margin-mobile md:px-page-margin py-gutter-lg ${
        openClass ? 'is-open' : ''
      }`}
    >
      <div className="menu-header-bar relative z-10 flex items-center justify-between border-b border-light-on-primary-container/30 pb-gutter-lg">
        <Link
          to="/"
          onClick={() => onClose(false)}
          className="font-mono text-mono-md uppercase tracking-widest text-on-forest-green"
        >
          <span>VOXTRACE</span>
        </Link>
        <button
          ref={closeBtnRef}
          id="close-menu-btn"
          type="button"
          aria-label="Close navigation menu"
          onClick={() => onClose(true)}
          className="inline-flex items-center justify-center w-11 h-11 rounded-full border border-light-on-primary-container/40 text-on-forest-green transition-colors duration-state-change ease-state-change hover:bg-acid-lime hover:text-on-acid-lime hover:border-acid-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acid-lime"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            close
          </span>
        </button>
      </div>

      <nav className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-2xl py-gutter-lg items-end">
        <ul className="menu-nav-list lg:col-span-7 flex flex-col gap-gutter-xs md:gap-gutter-sm">
          {isLandingNav
            ? LANDING_NAV_ITEMS.map((item, idx) => (
                <li key={item.section} className={`menu-stagger menu-stagger-${idx + 1}`}>
                  <Link
                    to={item.to}
                    onClick={(e) => {
                      if (onSectionClick) {
                        e.preventDefault();
                        onClose(false);
                        onSectionClick(item.section);
                      } else {
                        onClose(false);
                      }
                    }}
                    className="menu-nav-link group flex items-center gap-gutter-lg py-gutter-xs"
                  >
                    <span className="nav-link-index font-mono text-mono-sm text-light-on-primary-container transition-colors duration-200 tabular-nums">
                      {item.index}
                    </span>
                    <span className="nav-link-label font-display text-display-lg-mobile md:text-display-lg text-on-forest-green transition-colors duration-200">
                      {item.label}
                    </span>
                    <span
                      className="nav-active-dot w-2.5 h-2.5 rounded-full bg-acid-lime shrink-0"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))
            : APP_NAV_ITEMS.map((item, idx) => {
                const active = isActiveRoute(item.to);
                return (
                  <li key={item.label} className={`menu-stagger menu-stagger-${idx + 1}`}>
                    {item.to ? (
                      <Link
                        to={item.to}
                        onClick={() => onClose(false)}
                        aria-current={active ? 'page' : undefined}
                        className="menu-nav-link group flex items-center gap-gutter-lg py-gutter-xs"
                      >
                        <span className="nav-link-index font-mono text-mono-sm text-light-on-primary-container transition-colors duration-200 tabular-nums">
                          {item.index}
                        </span>
                        <span
                          className={`nav-link-label font-display text-headline-lg-mobile md:text-headline-lg transition-colors duration-200 ${
                            active ? 'text-acid-lime' : 'text-on-forest-green'
                          }`}
                        >
                          {item.label}
                        </span>
                        <span
                          className={`w-2.5 h-2.5 rounded-full bg-acid-lime shrink-0 ${
                            active ? 'opacity-100 scale-100' : 'nav-active-dot'
                          }`}
                          aria-hidden="true"
                        />
                      </Link>
                    ) : (
                      <span
                        aria-disabled="true"
                        className="flex items-center gap-gutter-lg py-gutter-xs opacity-55 cursor-not-allowed"
                      >
                        <span className="font-mono text-mono-sm text-light-on-primary-container tabular-nums">
                          {item.index}
                        </span>
                        <span className="font-display text-headline-lg-mobile md:text-headline-lg text-on-forest-green">
                          {item.label}
                        </span>
                        {item.badge && (
                          <span className="font-mono text-mono-sm uppercase px-gutter-sm py-0.5 rounded-full border border-light-on-primary-container/40 text-light-on-primary-container">
                            {item.badge}
                          </span>
                        )}
                      </span>
                    )}
                  </li>
                );
              })}
        </ul>

        <div className="menu-stagger menu-stagger-5 lg:col-span-5 flex flex-col gap-gutter-lg border-t lg:border-t-0 lg:border-l border-light-on-primary-container/30 pt-gutter-lg lg:pt-0 lg:pl-gutter-2xl">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm uppercase text-light-on-primary-container">
              {contextLabel}
            </span>
            <p className="font-headline text-headline-md text-acid-lime">{contextValue}</p>
          </div>
          <p className="font-body text-body-md text-light-on-primary-container max-w-prose">
            {contextDescription}
          </p>
          {(primaryCtaLabel && primaryCtaTo) || (secondaryCtaLabel && secondaryCtaTo) ? (
            <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-sm">
              {primaryCtaLabel && primaryCtaTo && (
                <Link
                  to={primaryCtaTo}
                  onClick={(e) => {
                    if (onPrimaryCtaClick) {
                      e.preventDefault();
                      onClose(false);
                      onPrimaryCtaClick();
                      return;
                    }
                    onClose(false);
                  }}
                  className="menu-cta-link inline-flex items-center justify-center gap-gutter-sm rounded-full bg-acid-lime text-on-acid-lime px-gutter-lg py-gutter-md font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acid-lime"
                >
                  <span>{primaryCtaLabel}</span>
                </Link>
              )}
              {secondaryCtaLabel && secondaryCtaTo && (
                <Link
                  to={secondaryCtaTo}
                  onClick={() => onClose(false)}
                  className="menu-cta-link inline-flex items-center justify-center gap-gutter-sm rounded-full border border-light-on-primary-container/40 text-on-forest-green px-gutter-lg py-gutter-md font-label text-label-lg transition-colors duration-state-change hover:border-acid-lime hover:text-acid-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acid-lime"
                >
                  <span>{secondaryCtaLabel}</span>
                </Link>
              )}
            </div>
          ) : null}

          {!isLandingNav && (
            <div className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-light-on-primary-container/30 pt-gutter-md">
              <span className="font-mono text-mono-sm text-light-on-primary-container truncate">
                {isAuthenticated ? user?.email || 'Signed in' : 'Demo mode · Local workspace'}
              </span>
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => {
                    void signOut().then(() => {
                      onClose(false);
                      navigate('/sign-in');
                    });
                  }}
                  className="inline-flex items-center justify-center rounded-full border border-light-on-primary-container/40 px-gutter-md py-gutter-xs font-mono text-mono-sm uppercase text-on-forest-green transition-colors duration-state-change hover:border-acid-lime hover:text-acid-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acid-lime"
                >
                  Sign out
                </button>
              ) : (
                <Link
                  to="/sign-in"
                  onClick={() => onClose(false)}
                  className="inline-flex items-center justify-center rounded-full border border-light-on-primary-container/40 px-gutter-md py-gutter-xs font-mono text-mono-sm uppercase text-on-forest-green transition-colors duration-state-change hover:border-acid-lime hover:text-acid-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acid-lime"
                >
                  Sign in
                </Link>
              )}
            </div>
          )}
        </div>
      </nav>

      <div className="menu-stagger menu-stagger-6 flex flex-wrap items-center justify-between gap-gutter-md border-t border-light-on-primary-container/30 pt-gutter-lg">
        <span className="font-mono text-mono-sm uppercase text-light-on-primary-container">
          12 Languages · Acoustic Assessment · Persistent Memory
        </span>
        <span className="font-mono text-mono-sm uppercase text-light-on-primary-container">
          VOXTRACE STUDIO
        </span>
      </div>
    </div>
  );
}
