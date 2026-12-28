import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Footer } from '../components/layout/Footer';
import { PageHeader } from '../components/layout/PageHeader';
import { SlideOutDrawer } from '../components/layout/SlideOutDrawer';
import { useAuth } from '../context/AuthContext';

export function RegisterPage() {
  const navigate = useNavigate();
  const { signUp, isSupabaseConfigured, isAuthenticated, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [authLoading, isAuthenticated, navigate]);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');
  const [formStatus, setFormStatus] = useState('');
  const [statusTone, setStatusTone] = useState<'info' | 'error' | 'success'>('info');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const openMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const confirmPasswordInputRef = useRef<HTMLInputElement | null>(null);

  const handleCloseMenu = (restoreFocus = true) => {
    setIsMenuOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => openMenuBtnRef.current?.focus({ preventScroll: true }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormStatus('');
    setStatusTone('info');

    const nameVal = fullName.trim();
    const emailVal = email.trim();
    let firstInvalid: HTMLInputElement | null = null;

    if (!nameVal || nameVal.length < 2) {
      setNameError('Please enter your full name.');
      firstInvalid = firstInvalid || nameInputRef.current;
    } else {
      setNameError('');
    }

    if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      setEmailError('Please enter a valid email address.');
      firstInvalid = firstInvalid || emailInputRef.current;
    } else {
      setEmailError('');
    }

    if (!password || password.length < 8) {
      setPasswordError('Password must be at least 8 characters.');
      firstInvalid = firstInvalid || passwordInputRef.current;
    } else {
      setPasswordError('');
    }

    if (!confirmPassword || confirmPassword !== password) {
      setConfirmPasswordError('Passwords do not match.');
      firstInvalid = firstInvalid || confirmPasswordInputRef.current;
    } else {
      setConfirmPasswordError('');
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    if (!isSupabaseConfigured) {
      setStatusTone('error');
      setFormStatus('Supabase Auth is not configured in frontend/.env.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await signUp(emailVal, password, nameVal);
      if (result.error) {
        setStatusTone('error');
        setFormStatus(result.error);
        return;
      }
      if (result.needsEmailConfirmation) {
        setStatusTone('success');
        setFormStatus(
          `Account created for ${emailVal}. Check your email to confirm your account, then sign in.`
        );
        return;
      }
      setStatusTone('success');
      setFormStatus('Account created. Redirecting to onboarding...');
      navigate('/onboarding', { replace: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased selection:bg-acid-lime selection:text-on-acid-lime min-h-screen flex flex-col justify-between">
      <SlideOutDrawer
        isOpen={isMenuOpen}
        onClose={handleCloseMenu}
        contextLabel="Practice Session"
        contextValue="VoxTrace Studio"
        contextDescription="Begin with a curated reading passage and receive phoneme-level acoustic assessment with persistent AI memory."
        primaryCtaLabel="Start Practicing"
        primaryCtaTo="/practice"
        secondaryCtaLabel="Sign in"
        secondaryCtaTo="/sign-in"
      />

      <PageHeader
        ref={openMenuBtnRef}
        onOpenMenu={() => setIsMenuOpen(true)}
        isMenuOpen={isMenuOpen}
      />

      <main className="flex-1 flex flex-col items-center justify-center px-page-margin-mobile md:px-page-margin py-section-sm md:py-section-md">
        <div className="w-full max-w-[680px] mx-auto flex flex-col items-center gap-gutter-2xl">
          <div className="flex flex-col items-center text-center gap-gutter-md">
            <span className="font-mono text-mono-sm uppercase tracking-widest text-light-on-surface-variant">
              Registration
            </span>
            <h1 className="font-display text-display-lg-mobile md:text-display-lg text-forest-green text-balance">
              Create your account.
            </h1>
            <p className="font-body text-body-lg text-light-on-surface-variant text-pretty max-w-prose">
              Start your journey towards clearer, more confident speech.
            </p>
          </div>

          <div className="w-full relative border border-light-outline-variant bg-light-surface px-gutter-lg md:px-section-sm py-gutter-2xl md:py-section-sm">
            <span
              className="pointer-events-none absolute -top-px -left-px w-2.5 h-2.5 border-t border-l border-forest-green"
              aria-hidden="true"
            />
            <span
              className="pointer-events-none absolute -top-px -right-px w-2.5 h-2.5 border-t border-r border-forest-green"
              aria-hidden="true"
            />
            <span
              className="pointer-events-none absolute -bottom-px -left-px w-2.5 h-2.5 border-b border-l border-forest-green"
              aria-hidden="true"
            />
            <span
              className="pointer-events-none absolute -bottom-px -right-px w-2.5 h-2.5 border-b border-r border-forest-green"
              aria-hidden="true"
            />

            <form id="registration-form" noValidate onSubmit={handleSubmit} className="flex flex-col gap-gutter-xl">
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="reg-name"
                  className="font-mono text-mono-sm uppercase tracking-wider text-light-on-surface-variant"
                >
                  <span>Full name</span>
                </label>
                <input
                  ref={nameInputRef}
                  id="reg-name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (nameError) setNameError('');
                  }}
                  placeholder="Your full name"
                  aria-describedby="name-error"
                  aria-invalid={nameError ? 'true' : undefined}
                  className={`w-full border-0 border-b ${
                    nameError ? 'border-light-error' : 'border-light-outline-variant'
                  } bg-transparent px-0 py-gutter-sm font-body text-body-lg text-light-on-surface placeholder:text-light-outline focus:border-forest-green focus:ring-0 transition-colors duration-state-change`}
                />
                <p id="name-error" role="alert" hidden={!nameError} className="font-mono text-mono-sm text-light-error pt-gutter-xs">
                  {nameError}
                </p>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="reg-email"
                  className="font-mono text-mono-sm uppercase tracking-wider text-light-on-surface-variant"
                >
                  <span>Email address</span>
                </label>
                <input
                  ref={emailInputRef}
                  id="reg-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError('');
                  }}
                  placeholder="name@domain.com"
                  aria-describedby="email-error"
                  aria-invalid={emailError ? 'true' : undefined}
                  className={`w-full border-0 border-b ${
                    emailError ? 'border-light-error' : 'border-light-outline-variant'
                  } bg-transparent px-0 py-gutter-sm font-body text-body-lg text-light-on-surface placeholder:text-light-outline focus:border-forest-green focus:ring-0 transition-colors duration-state-change`}
                />
                <p id="email-error" role="alert" hidden={!emailError} className="font-mono text-mono-sm text-light-error pt-gutter-xs">
                  {emailError}
                </p>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="reg-password"
                  className="font-mono text-mono-sm uppercase tracking-wider text-light-on-surface-variant"
                >
                  <span>Password</span>
                </label>

                <div className="relative flex items-center">
                  <input
                    ref={passwordInputRef}
                    id="reg-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError('');
                    }}
                    placeholder="Create a password"
                    aria-describedby="password-hint password-error"
                    aria-invalid={passwordError ? 'true' : undefined}
                    className={`w-full border-0 border-b ${
                      passwordError ? 'border-light-error' : 'border-light-outline-variant'
                    } bg-transparent pl-0 pr-10 py-gutter-sm font-body text-body-lg text-light-on-surface placeholder:text-light-outline focus:border-forest-green focus:ring-0 transition-colors duration-state-change`}
                  />
                  <button
                    id="toggle-password-btn"
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-0 inline-flex items-center justify-center w-9 h-9 rounded-full text-light-on-surface-variant hover:text-forest-green hover:bg-light-surface-container transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
                  >
                    <span id="toggle-password-icon" className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
                <p id="password-hint" className="font-mono text-mono-sm text-light-on-surface-variant pt-gutter-xs">
                  Use at least 8 characters.
                </p>
                <p id="password-error" role="alert" hidden={!passwordError} className="font-mono text-mono-sm text-light-error">
                  {passwordError}
                </p>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="reg-confirm-password"
                  className="font-mono text-mono-sm uppercase tracking-wider text-light-on-surface-variant"
                >
                  <span>Confirm password</span>
                </label>

                <div className="relative flex items-center">
                  <input
                    ref={confirmPasswordInputRef}
                    id="reg-confirm-password"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (confirmPasswordError) setConfirmPasswordError('');
                    }}
                    placeholder="Re-enter your password"
                    aria-describedby="confirm-password-error"
                    aria-invalid={confirmPasswordError ? 'true' : undefined}
                    className={`w-full border-0 border-b ${
                      confirmPasswordError ? 'border-light-error' : 'border-light-outline-variant'
                    } bg-transparent pl-0 pr-10 py-gutter-sm font-body text-body-lg text-light-on-surface placeholder:text-light-outline focus:border-forest-green focus:ring-0 transition-colors duration-state-change`}
                  />
                  <button
                    id="toggle-confirm-password-btn"
                    type="button"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    aria-pressed={showConfirmPassword}
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-0 inline-flex items-center justify-center w-9 h-9 rounded-full text-light-on-surface-variant hover:text-forest-green hover:bg-light-surface-container transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
                  >
                    <span
                      id="toggle-confirm-password-icon"
                      className="material-symbols-outlined text-title-lg"
                      aria-hidden="true"
                    >
                      {showConfirmPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
                <p
                  id="confirm-password-error"
                  role="alert"
                  hidden={!confirmPasswordError}
                  className="font-mono text-mono-sm text-light-error pt-gutter-xs"
                >
                  {confirmPasswordError}
                </p>
              </div>

              <div
                id="form-status"
                role={statusTone === 'error' ? 'alert' : 'status'}
                aria-live="polite"
                hidden={!formStatus}
                className={`font-body text-body-md text-center border px-gutter-md py-gutter-sm rounded-sm flex flex-col items-center gap-gutter-xs ${
                  statusTone === 'error'
                    ? 'text-light-error bg-light-error-container/30 border-light-error/40'
                    : 'text-forest-green bg-light-surface-container-low border-light-outline-variant'
                }`}
              >
                <span>{formStatus}</span>
                {statusTone === 'success' && (
                  <Link
                    to="/sign-in"
                    className="font-mono text-mono-sm uppercase underline decoration-acid-lime decoration-2 underline-offset-4 hover:text-light-primary"
                  >
                    Go to Sign in →
                  </Link>
                )}
              </div>

              <div className="flex flex-col items-center gap-gutter-sm pt-gutter-md">
                <button
                  id="create-account-btn"
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-gutter-sm rounded-full bg-acid-lime text-on-acid-lime px-gutter-2xl py-gutter-md font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-forest-green hover:text-on-forest-green disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface"
                >
                  <span>{isSubmitting ? 'Creating account...' : 'Create account'}</span>
                </button>
              </div>
            </form>
          </div>

          <p className="text-center font-body text-body-md text-light-on-surface-variant">
            <span>Already have an account?</span>{' '}
            <Link
              to="/sign-in"
              className="inline-block font-label text-label-lg text-light-on-surface underline decoration-acid-lime decoration-2 underline-offset-4 px-gutter-xs py-gutter-xs rounded-sm transition-colors duration-state-change hover:bg-acid-lime hover:text-on-acid-lime focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green"
            >
              <span>Sign in.</span>
            </Link>
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}
