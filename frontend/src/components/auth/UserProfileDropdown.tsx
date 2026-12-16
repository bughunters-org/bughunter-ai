import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, Shield, Settings } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';

export const UserProfileDropdown: React.FC = () => {
  const { profile, signOut } = useAuth();
  const { addToast } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  if (!profile) return null;

  const handleSignOut = async () => {
    setSigningOut(true);
    const res = await signOut();
    setSigningOut(false);
    setOpen(false);
    if (res.error) {
      addToast({ title: 'Sign out failed', description: res.error, variant: 'error' });
      return;
    }
    addToast({ title: 'Signed out', description: 'Your session has ended.', variant: 'info' });
    navigate('/login', { replace: true });
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-xl border border-[#E5EFEB] bg-white px-2.5 py-1.5 text-left transition-colors hover:border-[#A7E9DC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#167F70]"
      >
        {profile.avatarUrl ? (
          <img
            src={profile.avatarUrl}
            alt={profile.fullName}
            className="h-7 w-7 rounded-lg object-cover"
          />
        ) : (
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#DDF8F1] text-[11px] font-bold text-[#167F70]">
            {profile.initials}
          </div>
        )}
        <div className="hidden xl:block max-w-[130px]">
          <p className="truncate text-xs font-semibold text-[#172522]">{profile.fullName}</p>
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-[#687A76]" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-60 rounded-2xl border border-[#E5EFEB] bg-white p-1.5 shadow-xl"
        >
          <div className="border-b border-[#E5EFEB] px-3 py-2.5">
            <p className="truncate text-xs font-semibold text-[#172522]">{profile.fullName}</p>
            <p className="truncate text-[11px] text-[#687A76]">{profile.email}</p>
          </div>

          <div className="py-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                navigate('/app/settings?tab=profile');
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#172522] hover:bg-[#F6FCFA]"
            >
              <Settings className="h-3.5 w-3.5 text-[#687A76]" />
              Account Settings
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                navigate('/app/settings?tab=security');
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#172522] hover:bg-[#F6FCFA]"
            >
              <Shield className="h-3.5 w-3.5 text-[#687A76]" />
              Security Settings
            </button>
          </div>

          <div className="border-t border-[#E5EFEB] pt-1">
            <button
              type="button"
              role="menuitem"
              disabled={signingOut}
              onClick={handleSignOut}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#B4323B] hover:bg-[#FDF0F1] disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              {signingOut ? 'Signing out...' : 'Sign Out'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
