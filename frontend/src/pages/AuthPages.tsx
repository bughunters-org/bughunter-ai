import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowLeft, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';
import { useApp } from '@/context/AppContext';

const AuthShell: React.FC<{
  title: string;
  subtitle: string;
  children: React.ReactNode;
}> = ({ title, subtitle, children }) => {
  return (
    <div className="min-h-screen bg-white grid grid-cols-1 lg:grid-cols-2">
      {/* Left Mint Gradient Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-mint-gradient p-12 text-[#172522]">
        <Link to="/" aria-label="Return to BugHunter AI landing page">
          <BrandLogo size="lg" showTagline />
        </Link>

        <div className="max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/75 px-3.5 py-1.5 text-xs font-semibold text-[#167F70]">
            <Sparkles className="h-3.5 w-3.5" />
            Developer-Approved AI Auditing
          </div>
          <h2 className="font-display text-3xl font-bold leading-tight text-[#172522]">
            Detect hidden issues and review repairs with full control.
          </h2>
          <div className="space-y-3 rounded-2xl border border-white/60 bg-white/70 p-5 backdrop-blur-sm">
            {[
              'Five automated website testing categories',
              'Evidence-backed AI root-cause investigation',
              'Branch-safe GitHub repair previews & prompt exports',
            ].map((point) => (
              <div key={point} className="flex items-center gap-2.5 text-sm font-medium">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#167F70]" />
                <span>{point}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-[#172522]/70">
          Frontend workspace preview — authentication connects to Supabase/FastAPI in production.
        </p>
      </div>

      {/* Right Form Column */}
      <div className="flex flex-col justify-center px-4 py-10 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link to="/">
              <BrandLogo />
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#687A76] hover:text-[#172522]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </Link>
          </div>

          <Link
            to="/"
            className="hidden lg:inline-flex items-center gap-1.5 text-xs font-medium text-[#687A76] hover:text-[#172522] mb-8"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to website
          </Link>

          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">{title}</h1>
          <p className="mt-2 text-sm text-[#687A76]">{subtitle}</p>

          <div className="mt-7">{children}</div>
        </div>
      </div>
    </div>
  );
};

export const SignInPage: React.FC = () => {
  const navigate = useNavigate();
  const { addToast } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError('Please enter both your email and password.');
      return;
    }
    setError('');
    addToast({
      title: 'Signed into demo workspace',
      description: 'Authentication is simulated in frontend preview mode.',
      variant: 'info',
    });
    navigate('/app');
  };

  return (
    <AuthShell
      title="Welcome back."
      subtitle="Sign in to access your website audits, findings, and repair workflows."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-[#F6CED1] bg-[#FDF0F1] px-3.5 py-2.5 text-xs font-medium text-[#B4323B]">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="signin-email" className="block text-xs font-medium text-[#172522]">
            Email address
          </label>
          <input
            id="signin-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="mt-1.5 h-11 w-full rounded-xl border border-[#E5EFEB] bg-white px-3.5 text-sm text-[#172522] placeholder:text-[#9CB0AC] focus:border-[#5ED6C1] focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="signin-password" className="block text-xs font-medium text-[#172522]">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-[#167F70] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative mt-1.5">
            <input
              id="signin-password"
              type={showPass ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="h-11 w-full rounded-xl border border-[#E5EFEB] bg-white pl-3.5 pr-10 text-sm text-[#172522] placeholder:text-[#9CB0AC] focus:border-[#5ED6C1] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPass((p) => !p)}
              aria-label={showPass ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#687A76] hover:text-[#172522]"
            >
              {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <PrimaryButton type="submit" pill={false} className="w-full h-11">
          Sign In
        </PrimaryButton>

        <div className="relative py-2">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[#E5EFEB]" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-white px-2.5 text-[#687A76]">or</span>
          </div>
        </div>

        <SecondaryButton
          type="button"
          pill={false}
          className="w-full h-11"
          onClick={() =>
            addToast({
              title: 'Google Sign-In Placeholder',
              description: 'OAuth provider integration is not connected in this frontend preview.',
              variant: 'info',
            })
          }
        >
          Continue with Google (Placeholder)
        </SecondaryButton>

        <p className="pt-2 text-center text-xs text-[#687A76]">
          New to BugHunter AI?{' '}
          <Link to="/signup" className="font-semibold text-[#167F70] hover:underline">
            Create an account
          </Link>
        </p>
      </form>
    </AuthShell>
  );
};

export const SignUpPage: React.FC = () => {
  const navigate = useNavigate();
  const { addToast } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      setError('Please complete all required fields.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms of Service and Privacy Policy.');
      return;
    }
    setError('');
    addToast({
      title: 'Demo account created',
      description: 'Entering BugHunter AI demo workspace.',
      variant: 'success',
    });
    navigate('/app');
  };

  return (
    <AuthShell
      title="Create your BugHunter account."
      subtitle="Start testing websites and reviewing AI-assisted repairs."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-[#F6CED1] bg-[#FDF0F1] px-3.5 py-2.5 text-xs font-medium text-[#B4323B]">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="signup-name" className="block text-xs font-medium text-[#172522]">
            Full name
          </label>
          <input
            id="signup-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Morgan"
            className="mt-1.5 h-11 w-full rounded-xl border border-[#E5EFEB] bg-white px-3.5 text-sm text-[#172522] focus:border-[#5ED6C1] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="signup-email" className="block text-xs font-medium text-[#172522]">
            Work email
          </label>
          <input
            id="signup-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="alex@company.com"
            className="mt-1.5 h-11 w-full rounded-xl border border-[#E5EFEB] bg-white px-3.5 text-sm text-[#172522] focus:border-[#5ED6C1] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="signup-pass" className="block text-xs font-medium text-[#172522]">
              Password
            </label>
            <input
              id="signup-pass"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 8 chars"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#E5EFEB] bg-white px-3.5 text-sm text-[#172522] focus:border-[#5ED6C1] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="signup-confirm" className="block text-xs font-medium text-[#172522]">
              Confirm password
            </label>
            <input
              id="signup-confirm"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat password"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#E5EFEB] bg-white px-3.5 text-sm text-[#172522] focus:border-[#5ED6C1] focus:outline-none"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-[#687A76] cursor-pointer">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#CBD8D5] accent-[#167F70]"
          />
          <span>
            I agree to the Terms of Service and Privacy Policy for authorized website testing.
          </span>
        </label>

        <PrimaryButton type="submit" pill={false} className="w-full h-11">
          Create Account
        </PrimaryButton>

        <p className="pt-2 text-center text-xs text-[#687A76]">
          Already have an account?{' '}
          <Link to="/signin" className="font-semibold text-[#167F70] hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSent(true);
  };

  return (
    <AuthShell
      title="Reset your password."
      subtitle="Enter your account email and we will send password reset instructions."
    >
      {sent ? (
        <div className="rounded-2xl border border-[#BBE9D8] bg-[#EDF9F4] p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-[#21A67A]" />
          <h2 className="mt-3 font-display text-lg font-semibold text-[#172522]">
            Reset instructions prepared
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#687A76]">
            If an account exists for <span className="font-medium text-[#172522]">{email}</span>, a
            reset link would be dispatched once email delivery is connected.
          </p>
          <Link to="/signin" className="mt-5 inline-block">
            <SecondaryButton size="sm">Return to Sign In</SecondaryButton>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reset-email" className="block text-xs font-medium text-[#172522]">
              Email address
            </label>
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#E5EFEB] bg-white px-3.5 text-sm text-[#172522] focus:border-[#5ED6C1] focus:outline-none"
            />
          </div>
          <PrimaryButton type="submit" pill={false} className="w-full h-11">
            Send Reset Link
          </PrimaryButton>
          <p className="text-center text-xs text-[#687A76]">
            Remembered it?{' '}
            <Link to="/signin" className="font-semibold text-[#167F70] hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
};
