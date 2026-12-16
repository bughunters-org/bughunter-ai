import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { AuthActionResult, authService, OAuthProvider } from '@/services/authService';

export interface AuthUserProfile {
  id: string;
  fullName: string;
  email: string;
  avatarUrl?: string;
  initials: string;
  provider: string;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: AuthUserProfile | null;
  loading: boolean;
  isAuthenticated: boolean;
  isConfigured: boolean;
  isPasswordRecovery: boolean;
  sessionExpired: boolean;
  clearSessionExpired: () => void;
  signIn: (
    email: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<AuthActionResult<{ session: Session | null; user: User | null }>>;
  signUp: (params: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<
    AuthActionResult<{
      user: User | null;
      session: Session | null;
      needsEmailVerification: boolean;
    }>
  >;
  signInWithOAuth: (
    provider: OAuthProvider,
    redirectPath?: string | null
  ) => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
  resendVerificationEmail: (email: string) => Promise<AuthActionResult>;
  updateProfile: (fullName: string) => Promise<AuthActionResult<{ user: User | null }>>;
  signOut: () => Promise<AuthActionResult>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function buildProfile(user: User | null): AuthUserProfile | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const rawName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    user.email?.split('@')[0] ||
    'Developer';
  const email = user.email ?? '';
  const avatarUrl =
    typeof meta.avatar_url === 'string' ? meta.avatar_url : undefined;
  const parts = rawName.trim().split(/\s+/);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : rawName.slice(0, 2).toUpperCase();
  const provider =
    typeof user.app_metadata?.provider === 'string'
      ? user.app_metadata.provider
      : 'email';

  return {
    id: user.id,
    fullName: rawName,
    email,
    avatarUrl,
    initials,
    provider,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);
  const [sessionExpired, setSessionExpired] = useState<boolean>(false);

  const isConfigured = authService.isConfigured();

  useEffect(() => {
    let active = true;
    let hadActiveSession = false;

    const init = async () => {
      const result = await authService.getInitialSession();
      if (!active) return;
      const initialSession = result.data?.session ?? null;
      hadActiveSession = Boolean(initialSession);
      setSession(initialSession);
      setUser(initialSession?.user ?? null);
      setLoading(false);
    };

    init();

    const { unsubscribe } = authService.onAuthStateChange((event, nextSession) => {
      if (!active) return;

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'USER_UPDATED') {
        setIsPasswordRecovery(false);
      }

      if (event === 'SIGNED_OUT') {
        if (hadActiveSession) {
          setSessionExpired(true);
        }
        hadActiveSession = false;
      } else if (nextSession) {
        hadActiveSession = true;
        setSessionExpired(false);
      }

      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const clearSessionExpired = useCallback(() => setSessionExpired(false), []);

  const signIn = useCallback(
    async (email: string, password: string, rememberMe = true) => {
      setSessionExpired(false);
      const res = await authService.signInWithEmail(email, password, rememberMe);
      if (res.data?.session) {
        setSession(res.data.session);
        setUser(res.data.user ?? res.data.session.user);
      }
      return res;
    },
    []
  );

  const signUp = useCallback(
    async (params: { fullName: string; email: string; password: string }) => {
      const res = await authService.signUpWithEmail(params);
      if (res.data?.session) {
        setSession(res.data.session);
        setUser(res.data.user ?? res.data.session.user);
      }
      return res;
    },
    []
  );

  const signInWithOAuth = useCallback(
    (provider: OAuthProvider, redirectPath?: string | null) =>
      authService.signInWithOAuth(provider, redirectPath),
    []
  );

  const requestPasswordReset = useCallback(
    (email: string) => authService.requestPasswordReset(email),
    []
  );

  const updatePassword = useCallback(async (newPassword: string) => {
    const res = await authService.updatePassword(newPassword);
    if (!res.error) {
      setIsPasswordRecovery(false);
    }
    return res;
  }, []);

  const resendVerificationEmail = useCallback(
    (email: string) => authService.resendVerificationEmail(email),
    []
  );

  const updateProfile = useCallback(async (fullName: string) => {
    const res = await authService.updateUserProfile(fullName);
    if (res.data?.user) {
      setUser(res.data.user);
    }
    return res;
  }, []);

  const signOut = useCallback(async () => {
    setSessionExpired(false);
    const res = await authService.signOut();
    if (!res.error) {
      setSession(null);
      setUser(null);
    }
    return res;
  }, []);

  const profile = useMemo(() => buildProfile(user), [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        isAuthenticated: Boolean(session && user),
        isConfigured,
        isPasswordRecovery,
        sessionExpired,
        clearSessionExpired,
        signIn,
        signUp,
        signInWithOAuth,
        requestPasswordReset,
        updatePassword,
        resendVerificationEmail,
        updateProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
