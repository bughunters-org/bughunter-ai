import { EmailOtpType, Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type OAuthProvider = 'google' | 'github';

export interface AuthActionResult<T = void> {
  data?: T;
  error?: string;
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too short' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  checks: {
    minLength: boolean;
    hasUpper: boolean;
    hasLower: boolean;
    hasNumberOrSymbol: boolean;
  };
}

const EPHEMERAL_MARKER_KEY = 'bh_ephemeral_session';
const ACTIVE_TAB_MARKER_KEY = 'bh_active_tab_session';

const AUTH_LOOP_PATHS = new Set([
  '/login',
  '/signin',
  '/signup',
  '/forgot-password',
  '/verify-email',
  '/auth/callback',
]);

/**
 * Prevents open redirects by allowing only internal relative paths.
 */
export function sanitizeRedirectPath(
  rawPath: string | null | undefined,
  fallback = '/app'
): string {
  if (!rawPath || typeof rawPath !== 'string') return fallback;
  const trimmed = rawPath.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
  ) {
    return fallback;
  }
  const basePath = trimmed.split('?')[0].split('#')[0];
  if (AUTH_LOOP_PATHS.has(basePath)) {
    return fallback;
  }
  return trimmed;
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumberOrSymbol: /[\d!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password),
  };

  if (password.length === 0) {
    return { score: 0, label: 'Too short', checks };
  }

  const passedCount = Object.values(checks).filter(Boolean).length;
  if (!checks.minLength) {
    return { score: 1, label: 'Too short', checks };
  }
  if (passedCount <= 2) return { score: 2, label: 'Fair', checks };
  if (passedCount === 3) return { score: 3, label: 'Good', checks };
  return { score: 4, label: 'Strong', checks };
}

export function mapAuthError(err: unknown): string {
  const message =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message: unknown }).message)
      : 'An unexpected authentication error occurred.';

  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address before signing in. Check your inbox for the confirmation link.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Try signing in or resetting your password.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a few moments before trying again.';
  }
  if (lower.includes('expired') || lower.includes('invalid token')) {
    return 'Your authentication link or session has expired. Please request a new one.';
  }
  if (lower.includes('weak password') || lower.includes('password should be at least')) {
    return 'Password does not meet security requirements. Use at least 8 characters with mixed case and numbers.';
  }
  if (lower.includes('provider is not enabled')) {
    return 'This social sign-in provider is not enabled in your Supabase project configuration.';
  }
  return message;
}

const NOT_CONFIGURED_ERROR = import.meta.env.DEV
  ? 'Supabase authentication is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the project-root .env and restart the dev server.'
  : 'Authentication is currently unavailable due to a configuration error.';

export function getAuthConfigNotice(): { title: string; description: string } {
  if (import.meta.env.DEV) {
    return {
      title: 'Supabase Auth is not configured',
      description: NOT_CONFIGURED_ERROR
    };
  }
  return {
    title: 'Authentication configuration error',
    description: NOT_CONFIGURED_ERROR,
  };
}

export const authService = {
  isConfigured(): boolean {
    return isSupabaseConfigured && supabase !== null;
  },

  async getInitialSession(): Promise<AuthActionResult<{ session: Session | null }>> {
    if (!supabase) {
      return { data: { session: null } };
    }
    try {
      // If user previously chose "Remember me: off" and this is a brand new browser session,
      // clear the persisted Supabase token rather than keeping them signed in.
      const wasEphemeral = localStorage.getItem(EPHEMERAL_MARKER_KEY) === 'true';
      const hasActiveTab = sessionStorage.getItem(ACTIVE_TAB_MARKER_KEY) === 'true';
      if (wasEphemeral && !hasActiveTab) {
        localStorage.removeItem(EPHEMERAL_MARKER_KEY);
        await supabase.auth.signOut();
        return { data: { session: null } };
      }

      const { data, error } = await supabase.auth.getSession();
      if (error) {
        return { data: { session: null }, error: mapAuthError(error) };
      }
      return { data: { session: data.session } };
    } catch (err) {
      return { data: { session: null }, error: mapAuthError(err) };
    }
  },

  onAuthStateChange(callback: (event: string, session: Session | null) => void) {
    if (!supabase) {
      return { unsubscribe: () => {} };
    }
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      callback(event, session);
    });
    return { unsubscribe: () => data.subscription.unsubscribe() };
  },

  async signInWithEmail(
    email: string,
    password: string,
    rememberMe = true
  ): Promise<AuthActionResult<{ session: Session | null; user: User | null }>> {
    if (!supabase) return { error: NOT_CONFIGURED_ERROR };
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) return { error: mapAuthError(error) };

      if (rememberMe) {
        localStorage.removeItem(EPHEMERAL_MARKER_KEY);
      } else {
        localStorage.setItem(EPHEMERAL_MARKER_KEY, 'true');
        sessionStorage.setItem(ACTIVE_TAB_MARKER_KEY, 'true');
      }

      return { data: { session: data.session, user: data.user } };
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  },

  async signUpWithEmail(params: {
    fullName: string;
    email: string;
    password: string;
  }): Promise<
    AuthActionResult<{
      user: User | null;
      session: Session | null;
      needsEmailVerification: boolean;
    }>
  > {
    if (!supabase) return { error: NOT_CONFIGURED_ERROR };
    try {
      const callbackUrl = `${window.location.origin}/auth/callback`;
      const { data, error } = await supabase.auth.signUp({
        email: params.email.trim(),
        password: params.password,
        options: {
          emailRedirectTo: callbackUrl,
          data: {
            full_name: params.fullName.trim(),
          },
        },
      });
      if (error) return { error: mapAuthError(error) };

      const needsEmailVerification = Boolean(data.user && !data.session);
      return {
        data: {
          user: data.user,
          session: data.session,
          needsEmailVerification,
        },
      };
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  },

  /**
   * Starts OAuth sign-in.
   * For GitHub, explicitly limits scope to identity/email only (`read:user user:email`)
   * so repository repair/write permissions remain isolated to the GitHub Integration workflow.
   */
  async signInWithOAuth(
    provider: OAuthProvider,
    redirectPath?: string | null
  ): Promise<AuthActionResult> {
    if (!supabase) return { error: NOT_CONFIGURED_ERROR };
    try {
      const safeNext = sanitizeRedirectPath(redirectPath, '/app');
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        safeNext
      )}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: callbackUrl,
          scopes: provider === 'github' ? 'read:user user:email' : undefined,
        },
      });

      if (error) return { error: mapAuthError(error) };
      return {};
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  },

  async requestPasswordReset(email: string): Promise<AuthActionResult> {
    if (!supabase) return { error: NOT_CONFIGURED_ERROR };
    try {
      const redirectTo = `${window.location.origin}/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });
      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes('rate limit') || lower.includes('too many requests')) {
          return { error: mapAuthError(error) };
        }
        // Do not reveal whether the email exists for security reasons.
        return {};
      }
      return {};
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  },

  async updatePassword(newPassword: string): Promise<AuthActionResult> {
    if (!supabase) return { error: NOT_CONFIGURED_ERROR };
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) return { error: mapAuthError(error) };
      return {};
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  },

  async resendVerificationEmail(email: string): Promise<AuthActionResult> {
    if (!supabase) return { error: NOT_CONFIGURED_ERROR };
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) return { error: mapAuthError(error) };
      return {};
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  },

  async updateUserProfile(fullName: string): Promise<AuthActionResult<{ user: User | null }>> {
    if (!supabase) return { error: NOT_CONFIGURED_ERROR };
    try {
      const { data, error } = await supabase.auth.updateUser({
        data: { full_name: fullName.trim() },
      });
      if (error) return { error: mapAuthError(error) };
      return { data: { user: data.user } };
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  },

  async exchangeCodeForSession(code: string): Promise<AuthActionResult<{ session: Session | null }>> {
    if (!supabase) return { error: NOT_CONFIGURED_ERROR };
    try {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) return { error: mapAuthError(error) };
      return { data: { session: data.session } };
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  },

  async verifyOtpTokenHash(params: {
    tokenHash: string;
    type: EmailOtpType;
  }): Promise<AuthActionResult<{ session: Session | null }>> {
    if (!supabase) return { error: NOT_CONFIGURED_ERROR };
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        token_hash: params.tokenHash,
        type: params.type,
      });
      if (error) return { error: mapAuthError(error) };
      return { data: { session: data.session } };
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  },

  async getAccessToken(): Promise<string | null> {
    if (!supabase) return null;
    try {
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token ?? null;
    } catch {
      return null;
    }
  },

  async signOut(): Promise<AuthActionResult> {
    localStorage.removeItem(EPHEMERAL_MARKER_KEY);
    sessionStorage.removeItem(ACTIVE_TAB_MARKER_KEY);
    if (!supabase) return {};
    try {
      const { error } = await supabase.auth.signOut();
      if (error) return { error: mapAuthError(error) };
      return {};
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  },
};
