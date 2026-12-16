import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, X } from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { AuthBrandingPanel } from '@/components/auth/AuthBrandingPanel';

interface AuthLayoutProps {
  heading: string;
  description: string;
  children: React.ReactNode;
  footerNav?: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  heading,
  description,
  children,
  footerNav,
}) => {
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  return (
    <div className="min-h-screen bg-white text-[#172522] grid grid-cols-1 lg:grid-cols-2">
      {/* Left Section — Authentication Form */}
      <div className="flex flex-col justify-between px-5 py-8 sm:px-10 lg:px-14 xl:px-20">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4">
          <Link to="/" aria-label="BugHunter AI Home">
            <BrandLogo />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5EFEB] bg-[#F6FCFA] px-3 py-1.5 text-xs font-medium text-[#687A76] transition-colors hover:border-[#A7E9DC] hover:text-[#172522] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#167F70]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>
        </div>

        {/* Form Container */}
        <main className="mx-auto my-8 w-full max-w-[420px]">
          <div className="mb-6">
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#172522]">
              {heading}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#687A76]">{description}</p>
          </div>

          {children}

          {footerNav && <div className="mt-6 text-center text-xs text-[#687A76]">{footerNav}</div>}
        </main>

        {/* Bottom Legal Footer */}
        <footer className="mx-auto flex w-full max-w-[420px] flex-wrap items-center justify-between gap-2 border-t border-[#E5EFEB] pt-4 text-[11px] text-[#687A76]">
          <span>© {new Date().getFullYear()} BugHunter AI</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="hover:text-[#172522] underline-offset-2 hover:underline"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('terms')}
              className="hover:text-[#172522] underline-offset-2 hover:underline"
            >
              Terms of Service
            </button>
          </div>
        </footer>
      </div>

      {/* Right Section — Branded Mint/Aqua Panel (hidden on mobile) */}
      <AuthBrandingPanel />

      {/* Legal Policy Modal */}
      {legalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172522]/35 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
        >
          <div className="relative w-full max-w-md rounded-[20px] border border-[#E5EFEB] bg-white p-6 shadow-xl">
            <button
              type="button"
              onClick={() => setLegalModal(null)}
              aria-label="Close dialog"
              className="absolute right-4 top-4 rounded-lg p-1 text-[#687A76] hover:bg-[#F6FCFA] hover:text-[#172522]"
            >
              <X className="h-4 w-4" />
            </button>
            <h2 id="legal-modal-title" className="font-display text-lg font-semibold text-[#172522]">
              {legalModal === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#687A76]">
              {legalModal === 'privacy'
                ? 'BugHunter AI uses Supabase Authentication for secure session management. OAuth sign-in requests minimal identity profile and email access only. Website scanning and repository repair workflows require explicit user authorization.'
                : 'By creating an account, you agree to run automated tests only against websites you own or have explicit permission to test, and to review proposed repairs before applying them to production codebases.'}
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] px-4 py-2 text-xs font-semibold text-[#172522] hover:border-[#5ED6C1]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
