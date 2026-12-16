import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import { AuthLayout } from '@/components/auth/AuthLayout';
import {
  AuthForm,
  AuthInput,
  FormError,
  PasswordInput,
  PasswordStrengthIndicator,
  VerificationNotice,
} from '@/components/auth/AuthInputs';
import { SocialLoginButton } from '@/components/auth/SocialLoginButton';
import { PrimaryButton } from '@/components/ui/Buttons';
import {
  evaluatePasswordStrength,
  getAuthConfigNotice,
  OAuthProvider,
  sanitizeRedirectPath,
} from '@/services/authService';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const SignupPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { signUp, signInWithOAuth, isConfigured } = useAuth();
  const { addToast } = useApp();

  const params = new URLSearchParams(location.search);
  const redirectTarget = sanitizeRedirectPath(params.get('redirect'), '/app');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
    terms?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<OAuthProvider | null>(null);

  const isBusy = submitting || oauthLoading !== null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;

    const nextErrors: typeof fieldErrors = {};
    if (!fullName.trim() || fullName.trim().length < 2) {
      nextErrors.fullName = 'Please enter your full name.';
    }
    if (!email.trim()) {
      nextErrors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    const strength = evaluatePasswordStrength(password);
    if (!strength.checks.minLength) {
      nextErrors.password = 'Password must be at least 8 characters long.';
    } else if (strength.score < 2) {
      nextErrors.password = 'Choose a stronger password using mixed case or numbers.';
    }

    if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    if (!acceptedTerms) {
      nextErrors.terms = 'You must accept the Terms of Service and Privacy Policy.';
    }

    setFieldErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    const result = await signUp({ fullName, email, password });
    setSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      return;
    }

    if (result.data?.needsEmailVerification) {
      navigate(`/verify-email?email=${encodeURIComponent(email.trim())}`, {
        replace: true,
      });
      return;
    }

    addToast({ title: 'Account created', description: 'Welcome to BugHunter AI.', variant: 'success' });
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
      heading="Start hunting bugs"
      description="Create your BugHunter AI account."
      footerNav={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#167F70] hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <div className="space-y-4">
        {!isConfigured && (() => {
          const notice = getAuthConfigNotice();
          return (
            <VerificationNotice
              variant="config"
              title={notice.title}
              description={notice.description}
            />
          );
        })()}

        <FormError message={formError} />

        <AuthForm onSubmit={handleSubmit}>
          <AuthInput
            id="signup-fullname"
            label="Full name"
            type="text"
            autoComplete="name"
            placeholder="Alex Morgan"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={fieldErrors.fullName}
            disabled={isBusy}
            icon={<User className="h-4 w-4" />}
          />

          <AuthInput
            id="signup-email"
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
            id="signup-password"
            label="Password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            disabled={isBusy}
          />

          <PasswordStrengthIndicator password={password} />

          <PasswordInput
            id="signup-confirm-password"
            label="Confirm password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={fieldErrors.confirmPassword}
            disabled={isBusy}
          />

          <div>
            <label className="flex items-start gap-2.5 text-xs text-[#687A76] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                disabled={isBusy}
                aria-invalid={Boolean(fieldErrors.terms)}
                className="mt-0.5 h-4 w-4 rounded border-[#CBD8D5] accent-[#167F70]"
              />
              <span>
                I accept the Terms of Service and Privacy Policy for authorized website testing.
              </span>
            </label>
            {fieldErrors.terms && (
              <p className="mt-1.5 text-xs font-medium text-[#B4323B]" role="alert">
                {fieldErrors.terms}
              </p>
            )}
          </div>

          <PrimaryButton
            type="submit"
            pill={false}
            loading={submitting}
            disabled={isBusy}
            className="h-11 w-full"
          >
            {submitting ? 'Creating Account...' : 'Create Account'}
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
