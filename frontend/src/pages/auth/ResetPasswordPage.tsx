import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import { AuthLayout } from '@/components/auth/AuthLayout';
import {
  AuthForm,
  FormError,
  PasswordInput,
  PasswordStrengthIndicator,
  VerificationNotice,
} from '@/components/auth/AuthInputs';
import { AuthLoadingScreen } from '@/components/auth/AuthLoadingScreen';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';
import { evaluatePasswordStrength, getAuthConfigNotice } from '@/services/authService';

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { loading, isAuthenticated, isPasswordRecovery, isConfigured, updatePassword } = useAuth();
  const { addToast } = useApp();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);

  if (loading) {
    return <AuthLoadingScreen message="Validating password recovery session..." />;
  }

  const hasValidRecoverySession = isPasswordRecovery || isAuthenticated;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const nextErrors: typeof fieldErrors = {};
    const strength = evaluatePasswordStrength(password);
    if (!strength.checks.minLength) {
      nextErrors.password = 'Password must be at least 8 characters long.';
    } else if (strength.score < 2) {
      nextErrors.password = 'Choose a stronger password using mixed case or numbers.';
    }
    if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    setFieldErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    const res = await updatePassword(password);
    setSubmitting(false);

    if (res.error) {
      setFormError(res.error);
      return;
    }

    setCompleted(true);
    addToast({
      title: 'Password updated',
      description: 'Your account password has been updated securely.',
      variant: 'success',
    });
  };

  return (
    <AuthLayout
      heading="Create a new password"
      description="Choose a strong password for your BugHunter AI account."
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

        {completed ? (
          <VerificationNotice
            variant="success"
            title="Password updated successfully"
            description="You can now access your BugHunter AI workspace with your new password."
          >
            <div className="pt-2">
              <PrimaryButton
                type="button"
                size="sm"
                pill={false}
                className="w-full justify-center"
                onClick={() => navigate('/app', { replace: true })}
              >
                Continue to Workspace
              </PrimaryButton>
            </div>
          </VerificationNotice>
        ) : !hasValidRecoverySession ? (
          <VerificationNotice
            variant="config"
            title="Recovery session required"
            description="This password reset link is missing, invalid, or has expired. Request a fresh password recovery email to continue."
          >
            <div className="pt-2">
              <Link to="/forgot-password">
                <SecondaryButton size="sm" pill={false} className="w-full justify-center">
                  Request New Reset Link
                </SecondaryButton>
              </Link>
            </div>
          </VerificationNotice>
        ) : (
          <>
            <FormError message={formError} />
            <AuthForm onSubmit={handleSubmit}>
              <PasswordInput
                id="reset-new-password"
                label="New password"
                autoComplete="new-password"
                placeholder="Enter a strong password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
                disabled={submitting}
              />

              <PasswordStrengthIndicator password={password} />

              <PasswordInput
                id="reset-confirm-password"
                label="Confirm new password"
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={fieldErrors.confirmPassword}
                disabled={submitting}
              />

              <PrimaryButton
                type="submit"
                pill={false}
                loading={submitting}
                disabled={submitting}
                className="h-11 w-full"
              >
                {submitting ? 'Updating Password...' : 'Update Password'}
              </PrimaryButton>
            </AuthForm>
          </>
        )}
      </div>
    </AuthLayout>
  );
};
