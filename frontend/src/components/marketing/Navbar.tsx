import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ArrowRight } from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { PrimaryButton } from '@/components/ui/Buttons';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/utils/format';

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Features', href: '#features' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Testing', href: '#testing' },
  { label: 'AI Repair', href: '#ai-repair' },
  { label: 'Documentation', href: '#documentation' },
];

export const Navbar: React.FC = () => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleAnchorClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    setMobileOpen(false);
    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(() => {
        const el = document.querySelector(href);
        el?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
      return;
    }
    const target = document.querySelector(href);
    target?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full transition-all duration-200',
        scrolled
          ? 'border-b border-[#E5EFEB] bg-white/90 backdrop-blur-md shadow-[0_4px_20px_-8px_rgba(23,37,34,0.06)]'
          : 'bg-white/75 backdrop-blur-sm'
      )}
    >
      <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" aria-label="BugHunter AI Home">
          <BrandLogo />
        </Link>

        {/* Desktop Links */}
        <nav className="hidden lg:flex items-center gap-7" aria-label="Primary Navigation">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => handleAnchorClick(e, item.href)}
              className="text-sm font-medium text-[#687A76] transition-colors hover:text-[#172522]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden lg:flex items-center gap-3">
          {isAuthenticated ? (
            <Link to="/app">
              <PrimaryButton size="sm" className="px-5 py-2.5">
                Workspace
                <ArrowRight className="h-4 w-4" />
              </PrimaryButton>
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="px-3.5 py-2 text-sm font-medium text-[#172522] transition-colors hover:text-[#167F70]"
              >
                Sign In
              </Link>
              <Link to="/signup">
                <PrimaryButton size="sm" className="px-5 py-2.5">
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </PrimaryButton>
              </Link>
            </>
          )}
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label="Toggle navigation menu"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5EFEB] bg-white text-[#172522] lg:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#E5EFEB] bg-white px-4 pb-6 pt-3 lg:hidden">
          <nav className="flex flex-col space-y-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => handleAnchorClick(e, item.href)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#172522] hover:bg-[#F6FCFA]"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2.5 border-t border-[#E5EFEB] pt-4">
            {isAuthenticated ? (
              <Link to="/app" onClick={() => setMobileOpen(false)}>
                <PrimaryButton className="w-full justify-center">Workspace</PrimaryButton>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="w-full rounded-full border border-[#E5EFEB] py-2.5 text-center text-sm font-medium text-[#172522]"
                >
                  Sign In
                </Link>
                <Link to="/signup" onClick={() => setMobileOpen(false)}>
                  <PrimaryButton className="w-full justify-center">Get Started</PrimaryButton>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
