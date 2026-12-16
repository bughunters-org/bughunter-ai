import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getAuthConfigNotice } from '@/services/authService';
import { AuthLayout } from '@/components/auth/AuthLayout';
import {
  AuthForm,
  AuthInput,
  FormError,
  VerificationNotice,
} from '@/components/auth/AuthInputs';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ForgotPasswordPage: React.FC = () => {
  const { requestPasswordReset, isConfigured } = useAuth();
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!email.trim()) {
      setFieldError('Please enter your email address.');
      return;
    }
    if (!EMAIL_REGEX.test(email.trim())) {
      setFieldError('Please enter a valid email address.');
      return;
    }

    setFieldError(undefined);
    setFormError(null);
    setSubmitting(true);

    const res = await requestPasswordReset(email);
    setSubmitting(false);

    if (res.error) {
      setFormError(res.error);
      return;
    }

    setSubmitted(true);
  };

  return (
    <AuthLayout
      heading="Reset your password"
      description="Enter your email address and we will send password recovery instructions."
      footerNav={
        <>
          Remember your password?{' '}
          <Link to="/login" className="font-semibold text-[#167F70] hover:underline">
            Back to Sign In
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

        {submitted ? (
          <VerificationNotice
            variant="success"
            title="Check your inbox"
            description="If an account is associated with that email address, password reset instructions have been sent. The link will direct you to set a new password."
          >
            <div className="pt-2">
              <Link to="/login">
                <SecondaryButton size="sm" pill={false} className="w-full justify-center">
                  Return to Sign In
                </SecondaryButton>
              </Link>
            </div>
          </VerificationNotice>
        ) : (
          <AuthForm onSubmit={handleSubmit}>
            <AuthInput
              id="forgot-email"
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldError}
              disabled={submitting}
              icon={<Mail className="h-4 w-4" />}
            />

            <PrimaryButton
              type="submit"
              pill={false}
              loading={submitting}
              disabled={submitting}
              className="h-11 w-full"
            >
              {submitting ? 'Sending Reset Link...' : 'Send Reset Link'}
            </PrimaryButton>
          </AuthForm>
        )}
      </div>
    </AuthLayout>
  );
};
