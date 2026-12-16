import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import { AuthLayout } from '@/components/auth/AuthLayout';
import {
  AuthForm,
  AuthInput,
  FormError,
  PasswordInput,
  VerificationNotice,
} from '@/components/auth/AuthInputs';
import { SocialLoginButton } from '@/components/auth/SocialLoginButton';
import { PrimaryButton } from '@/components/ui/Buttons';
import { OAuthProvider, sanitizeRedirectPath } from '@/services/authService';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn, signInWithOAuth, isConfigured, sessionExpired, clearSessionExpired } = useAuth();
  const { addToast } = useApp();

  const params = new URLSearchParams(location.search);
  const redirectTarget = sanitizeRedirectPath(
    params.get('redirect') ?? (location.state as { from?: string } | null)?.from,
    '/app'
  );

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<OAuthProvider | null>(null);

  const isBusy = submitting || oauthLoading !== null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;

    const nextErrors: { email?: string; password?: string } = {};
    if (!email.trim()) {
      nextErrors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!password) {
      nextErrors.password = 'Password is required.';
    }

    setFieldErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    const result = await signIn(email, password, rememberMe);
    setSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      return;
    }

    clearSessionExpired();
    addToast({ title: 'Welcome back to BugHunter AI', variant: 'success' });
    navigate(redirectTarget, { replace: true });
  };

  const handleOAuth = async (provider: OAuthProvider) => {
    if (isBusy) return;
    setFormError(null);
    setOauthLoading(provider);
    const result = await signInWithOAuth(provider, redirectTarget);
    if (result.error) {
      setOauthLoading(null);
      setFormError(result.error);
    }
  };

  return (
    <AuthLayout
      heading="Welcome back"
      description="Sign in to continue your BugHunter AI workspace."
      footerNav={
        <>
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="font-semibold text-[#167F70] hover:underline">
            Sign up
          </Link>
        </>
      }
    >
      <div className="space-y-4">
        {!isConfigured && (
          <VerificationNotice
            variant="config"
            title="Supabase Auth is not configured"
            description="Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in frontend/.env.local to enable live authentication. Authentication is never simulated."
          />
        )}

        {sessionExpired && (
          <VerificationNotice
            variant="config"
            title="Session ended or expired"
            description="Please sign in again to continue accessing your workspace."
          />
        )}

        <FormError message={formError} />

        <AuthForm onSubmit={handleSubmit}>
          <AuthInput
            id="login-email"
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
            disabled={isBusy}
            icon={<Mail className="h-4 w-4" />}
          />

          <PasswordInput
            id="login-password"
            label="Password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            disabled={isBusy}
            rightSlot={
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[#167F70] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#167F70] rounded"
              >
                Forgot password?
              </Link>
            }
          />

          <div className="flex items-center justify-between pt-0.5">
            <label className="inline-flex items-center gap-2 text-xs text-[#687A76] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                disabled={isBusy}
                className="h-4 w-4 rounded border-[#CBD8D5] accent-[#167F70]"
              />
              <span>Remember me</span>
            </label>
          </div>

          <PrimaryButton
            type="submit"
            pill={false}
            loading={submitting}
            disabled={isBusy}
            className="h-11 w-full"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </PrimaryButton>
        </AuthForm>

        {/* Divider */}
        <div className="relative py-2">
          <div className="absolute inset-0 flex items-center" aria-hidden="true">
            <div className="w-full border-t border-[#E5EFEB]" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-white px-3 text-[#687A76]">Or continue with</span>
          </div>
        </div>

        {/* Social Auth */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <SocialLoginButton
            provider="google"
            onClick={() => handleOAuth('google')}
            loading={oauthLoading === 'google'}
            disabled={isBusy}
          />
          <SocialLoginButton
            provider="github"
            onClick={() => handleOAuth('github')}
            loading={oauthLoading === 'github'}
            disabled={isBusy}
          />
        </div>

        <p className="text-center text-[11px] text-[#687A76]">
          GitHub sign-in verifies your identity only and never grants repository repair access.
        </p>
      </div>
    </AuthLayout>
  );
};
