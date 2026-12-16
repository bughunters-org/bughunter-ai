import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authService, sanitizeRedirectPath } from '@/services/authService';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { FormError, VerificationNotice } from '@/components/auth/AuthInputs';
import { AuthLoadingScreen } from '@/components/auth/AuthLoadingScreen';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';

export const AuthCallbackPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(true);

  useEffect(() => {
    let active = true;

    const handleCallback = async () => {
      if (!authService.isConfigured()) {
        if (active) {
          setError(
            'Supabase authentication is not configured in this environment. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
          );
          setProcessing(false);
        }
        return;
      }

      const queryParams = new URLSearchParams(location.search);
      const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));

      const oauthError =
        queryParams.get('error_description') ||
        queryParams.get('error') ||
        hashParams.get('error_description') ||
        hashParams.get('error');

      if (oauthError) {
        if (active) {
          setError(oauthError);
          setProcessing(false);
        }
        return;
      }

      const code = queryParams.get('code');
      if (code) {
        const exchangeRes = await authService.exchangeCodeForSession(code);
        if (exchangeRes.error) {
          if (active) {
            setError(exchangeRes.error);
            setProcessing(false);
          }
          return;
        }
      }

      const sessionRes = await authService.getInitialSession();
      if (!active) return;

      if (sessionRes.error || !sessionRes.data?.session) {
        setError(
          sessionRes.error ??
            'Could not establish an authenticated session from this callback. Please try signing in again.'
        );
        setProcessing(false);
        return;
      }

      const type = queryParams.get('type') || hashParams.get('type');
      if (type === 'recovery') {
        navigate('/reset-password', { replace: true });
        return;
      }

      const nextPath = sanitizeRedirectPath(queryParams.get('next'), '/app');
      navigate(nextPath, { replace: true });
    };

    handleCallback();
    return () => {
      active = false;
    };
  }, [location.search, location.hash, navigate]);

  if (processing) {
    return <AuthLoadingScreen message="Completing authentication..." />;
  }

  return (
    <AuthLayout
      heading="Authentication callback"
      description="We could not complete your sign-in request."
    >
      <div className="space-y-4">
        <FormError message={error} />
        <VerificationNotice
          variant="config"
          title="Need help?"
          description="OAuth callbacks require matching Redirect URLs in Supabase and valid provider credentials."
        />
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Link to="/login" className="flex-1">
            <PrimaryButton pill={false} className="h-11 w-full justify-center">
              Return to Sign In
            </PrimaryButton>
          </Link>
          <Link to="/" className="flex-1">
            <SecondaryButton pill={false} className="h-11 w-full justify-center">
              Back to Home
            </SecondaryButton>
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
};
