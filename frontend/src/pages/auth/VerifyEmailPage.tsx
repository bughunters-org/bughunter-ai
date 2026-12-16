import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Mail, RefreshCw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getAuthConfigNotice } from '@/services/authService';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { AuthInput, FormError, VerificationNotice } from '@/components/auth/AuthInputs';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';

export const VerifyEmailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { resendVerificationEmail, isConfigured } = useAuth();

  const [email, setEmail] = useState(searchParams.get('email') ?? '');
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [resentSuccess, setResentSuccess] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resending || cooldown > 0) return;
    if (!email.trim()) {
      setError('Enter the email address you registered with.');
      return;
    }

    setError(null);
    setResentSuccess(false);
    setResending(true);
    const res = await resendVerificationEmail(email);
    setResending(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    setResentSuccess(true);
    setCooldown(45);
  };

  return (
    <AuthLayout
      heading="Verify your email"
      description="Confirm your email address to activate your BugHunter AI account."
      footerNav={
        <Link to="/login" className="font-semibold text-[#167F70] hover:underline">
          Return to Sign In
        </Link>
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

        <VerificationNotice
          variant="verification"
          title="Verification instructions"
          description={
            email
              ? `We sent a confirmation link to ${email}. Click the link in your inbox to verify your account and sign in.`
              : 'Click the confirmation link sent to your email inbox to verify your account and sign in.'
          }
        />

        <FormError message={error} />

        {resentSuccess && (
          <VerificationNotice
            variant="success"
            title="Verification email dispatched"
            description="Please check your inbox and spam folder for the updated verification link."
          />
        )}

        <form onSubmit={handleResend} className="space-y-3 pt-1">
          <AuthInput
            id="verify-email-input"
            label="Email address"
            type="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={resending}
            icon={<Mail className="h-4 w-4" />}
          />

          <PrimaryButton
            type="submit"
            pill={false}
            loading={resending}
            disabled={resending || cooldown > 0}
            className="h-11 w-full"
          >
            <RefreshCw className="h-4 w-4" />
            {cooldown > 0
              ? `Resend available in ${cooldown}s`
              : resending
                ? 'Sending...'
                : 'Resend Verification Email'}
          </PrimaryButton>
        </form>

        <Link to="/login" className="block">
          <SecondaryButton type="button" pill={false} className="h-11 w-full justify-center">
            Back to Login
          </SecondaryButton>
        </Link>
      </div>
    </AuthLayout>
  );
};
