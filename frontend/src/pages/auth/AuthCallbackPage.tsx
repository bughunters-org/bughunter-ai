import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { EmailOtpType } from '@supabase/supabase-js';
import {
  authService,
  getAuthConfigNotice,
  sanitizeRedirectPath,
} from '@/services/authService';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { FormError, VerificationNotice } from '@/components/auth/AuthInputs';
import { AuthLoadingScreen } from '@/components/auth/AuthLoadingScreen';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';

const VALID_OTP_TYPES = new Set<EmailOtpType>([
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
]);

export const AuthCallbackPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(true);
  const hasProcessedRef = useRef(false);

  useEffect(() => {
    // Prevent React StrictMode from double-exchanging single-use PKCE/OTP tokens.
    if (hasProcessedRef.current) return;
    hasProcessedRef.current = true;

    let active = true;

    const handleCallback = async () => {
      if (!authService.isConfigured()) {
        if (active) {
          setError(getAuthConfigNotice().description);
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

      // Check if detectSessionInUrl already established a session before exchanging manually.
      let sessionRes = await authService.getInitialSession();
      if (!active) return;

      const tokenHash = queryParams.get('token_hash');
      const rawType = queryParams.get('type') || hashParams.get('type');
      const code = queryParams.get('code');

      if (!sessionRes.data?.session) {
        if (tokenHash && rawType && VALID_OTP_TYPES.has(rawType as EmailOtpType)) {
          const verifyRes = await authService.verifyOtpTokenHash({
            tokenHash,
            type: rawType as EmailOtpType,
          });
          if (!active) return;
          if (verifyRes.error) {
            setError(verifyRes.error);
            setProcessing(false);
            return;
          }
          sessionRes = await authService.getInitialSession();
        } else if (code) {
          const exchangeRes = await authService.exchangeCodeForSession(code);
          if (!active) return;
          if (exchangeRes.error) {
            // If detectSessionInUrl finished concurrently, a session may still exist.
            sessionRes = await authService.getInitialSession();
            if (!active) return;
            if (!sessionRes.data?.session) {
              setError(
                exchangeRes.error.toLowerCase().includes('code verifier')
                  ? 'Email link verification could not auto-sign you in from this browser. If your email was confirmed, please sign in with your email and password.'
                  : exchangeRes.error
              );
              setProcessing(false);
              return;
            }
          } else {
            sessionRes = await authService.getInitialSession();
          }
        }
      }

      if (!active) return;

      if (sessionRes.error || !sessionRes.data?.session) {
        setError(
          sessionRes.error ??
            'Could not establish an authenticated session from this callback. Please try signing in.'
        );
        setProcessing(false);
        return;
      }

      if (rawType === 'recovery') {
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
          description="If you already confirmed your email, return to Sign In. Otherwise ensure your Supabase Redirect URLs include /auth/callback."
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
