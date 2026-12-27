export function Footer() {
  return (
    <footer className="border-t border-light-outline-variant bg-light-surface text-light-on-surface py-gutter-xl">
      <div className="w-full max-w-[1360px] mx-auto px-page-margin-mobile md:px-page-margin flex flex-col md:flex-row items-start md:items-center justify-between gap-gutter-lg">
        <div className="flex items-center gap-gutter-md">
          <span className="font-mono text-mono-md uppercase tracking-widest text-light-on-surface">
            VOXTRACE
          </span>
          <span className="text-light-outline-variant" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
            Speech Assessment &amp; Learner Memory
          </span>
        </div>
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-gutter-lg">
          <a
            href="#privacy-policy"
            onClick={(e) => e.preventDefault()}
            className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change"
          >
            Privacy Policy
          </a>
          <a
            href="#terms-of-service"
            onClick={(e) => e.preventDefault()}
            className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change"
          >
            Terms of Service
          </a>
          <a
            href="#contact"
            onClick={(e) => e.preventDefault()}
            className="font-label text-label-lg text-light-on-surface-variant hover:text-light-on-surface transition-colors duration-state-change"
          >
            Contact
          </a>
        </nav>
        <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
          © 2026 VOXTRACE
        </span>
      </div>
    </footer>
  );
}
