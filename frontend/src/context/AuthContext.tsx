import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { setAuthContext } from '../services/api';

export const DEMO_USER_ID = 'local-demo-user';
const DEMO_MODE_STORAGE_KEY = 'voxtrace.demo_mode.v1';

function readDemoModeFlag(): boolean {
  try {
    return sessionStorage.getItem(DEMO_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeDemoModeFlag(enabled: boolean): void {
  try {
    if (enabled) {
      sessionStorage.setItem(DEMO_MODE_STORAGE_KEY, 'true');
    } else {
      sessionStorage.removeItem(DEMO_MODE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

interface AuthActionResult {
  error: string | null;
  needsEmailConfirmation?: boolean;
  session?: Session | null;
}

export interface AuthContextValue {
  isSupabaseConfigured: boolean;
  session: Session | null;
  user: User | null;
  accessToken: string | null;
  /** Authenticated Supabase UUID, or 'local-demo-user' when browsing in demo mode. */
  effectiveUserId: string;
  /** True ONLY when signed in with a verified Supabase Auth session. */
  isAuthenticated: boolean;
  /** True when the user explicitly opted into Demo Mode without a real Supabase session. */
  isDemoMode: boolean;
  displayName: string;
  loading: boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (email: string, password: string, fullName: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<AuthActionResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function deriveDisplayName(user: User | null): string {
  if (!user) return 'Learner';
  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const fullName =
    (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta?.name === 'string' && meta.name.trim());
  if (fullName) return fullName;
  if (user.email) {
    const prefix = user.email.split('@')[0]?.trim();
    if (prefix) return prefix;
  }
  return 'Learner';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => readDemoModeFlag());
  const [loading, setLoading] = useState<boolean>(Boolean(supabase));

  useEffect(() => {
    if (!supabase) {
      setAuthContext(null, null);
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const nextSession = data.session ?? null;
        setSession(nextSession);
        setAuthContext(nextSession?.access_token ?? null, nextSession?.user?.id ?? null);
        if (nextSession?.user) {
          writeDemoModeFlag(false);
          setIsDemoMode(false);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession ?? null);
      setAuthContext(nextSession?.access_token ?? null, nextSession?.user?.id ?? null);
      if (nextSession?.user) {
        writeDemoModeFlag(false);
        setIsDemoMode(false);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const enterDemoMode = useCallback(() => {
    writeDemoModeFlag(true);
    setIsDemoMode(true);
  }, []);

  const exitDemoMode = useCallback(() => {
    writeDemoModeFlag(false);
    setIsDemoMode(false);
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    if (!supabase) {
      return { error: 'Supabase authentication is not configured in this environment.' };
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      return { error: error.message };
    }
    writeDemoModeFlag(false);
    setIsDemoMode(false);
    setSession(data.session ?? null);
    setAuthContext(data.session?.access_token ?? null, data.session?.user?.id ?? null);
    return { error: null, session: data.session ?? null };
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, fullName: string): Promise<AuthActionResult> => {
      if (!supabase) {
        return { error: 'Supabase authentication is not configured in this environment.' };
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      });
      if (error) {
        return { error: error.message };
      }
      if (data.session) {
        setSession(data.session);
        setAuthContext(data.session.access_token, data.session.user.id);
        return { error: null, session: data.session, needsEmailConfirmation: false };
      }
      return { error: null, session: null, needsEmailConfirmation: true };
    },
    []
  );

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    writeDemoModeFlag(false);
    setIsDemoMode(false);
    setSession(null);
    setAuthContext(null, null);
  }, []);

  const resetPassword = useCallback(async (email: string): Promise<AuthActionResult> => {
    if (!supabase) {
      return { error: 'Supabase authentication is not configured in this environment.' };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/sign-in`,
    });
    if (error) {
      return { error: error.message };
    }
    return { error: null };
  }, []);

  const user = session?.user ?? null;
  const isAuthenticated = Boolean(user);

  const value = useMemo<AuthContextValue>(
    () => ({
      isSupabaseConfigured,
      session,
      user,
      accessToken: session?.access_token ?? null,
      effectiveUserId: user?.id ?? DEMO_USER_ID,
      isAuthenticated,
      isDemoMode: !isAuthenticated && isDemoMode,
      displayName: deriveDisplayName(user),
      loading,
      enterDemoMode,
      exitDemoMode,
      signIn,
      signUp,
      signOut,
      resetPassword,
    }),
    [
      session,
      user,
      isAuthenticated,
      isDemoMode,
      loading,
      enterDemoMode,
      exitDemoMode,
      signIn,
      signUp,
      signOut,
      resetPassword,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return ctx;
}
