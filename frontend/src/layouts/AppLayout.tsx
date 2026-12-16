import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  PlusCircle,
  History,
  Bug,
  BrainCircuit,
  Wrench,
  Github,
  GitPullRequest,
  Settings,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Search,
  LogOut,
  ExternalLink,
} from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { PrimaryButton } from '@/components/ui/Buttons';
import { UserProfileDropdown } from '@/components/auth/UserProfileDropdown';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/utils/format';

interface NavItem {
  label: string;
  to: string;
  icon: React.FC<{ className?: string }>;
  end?: boolean;
}

const MAIN_NAV: NavItem[] = [
  { label: 'Overview', to: '/app', icon: LayoutDashboard, end: true },
  { label: 'New Scan', to: '/app/new-scan', icon: PlusCircle },
  { label: 'Scan History', to: '/app/scans', icon: History },
  { label: 'Findings', to: '/app/findings', icon: Bug },
  { label: 'AI Investigation', to: '/app/investigation', icon: BrainCircuit },
  { label: 'AI Repairs', to: '/app/repair-prompt', icon: Wrench },
  { label: 'GitHub Repositories', to: '/app/github', icon: Github },
  { label: 'Repair History', to: '/app/repairs', icon: GitPullRequest },
  { label: 'Settings', to: '/app/settings', icon: Settings },
];

const ROUTE_TITLES: Record<string, string> = {
  '/app': 'Overview',
  '/app/new-scan': 'New Scan',
  '/app/live-scan': 'Live Scan',
  '/app/scans': 'Scan History',
  '/app/findings': 'Findings',
  '/app/investigation': 'AI Investigation',
  '/app/repair-prompt': 'AI Repair Prompt',
  '/app/github': 'GitHub Repositories',
  '/app/github-repair': 'GitHub Repair Preview',
  '/app/repairs': 'Repair History',
  '/app/settings': 'Settings',
};

export const AppLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const { user, addToast } = useApp();
  const { profile, signOut } = useAuth();

  const displayName = profile?.fullName ?? user.name;
  const displayEmail = profile?.email ?? user.email;
  const displayInitials = profile?.initials ?? user.avatarInitials;

  const handleSidebarSignOut = async () => {
    setAccountMenuOpen(false);
    await signOut();
    addToast({ title: 'Signed out', description: 'Your session has ended.', variant: 'info' });
    navigate('/login', { replace: true });
  };

  const currentBreadcrumb = (() => {
    if (location.pathname.startsWith('/app/findings/')) return 'Finding Details';
    if (location.pathname.startsWith('/app/repairs/')) return 'Repair Details';
    if (location.pathname.startsWith('/app/live-scan')) return 'Live Scan';
    return ROUTE_TITLES[location.pathname] ?? 'Workspace';
  })();

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickQuery.trim()) return;
    navigate(`/app/findings?q=${encodeURIComponent(quickQuery.trim())}`);
    setQuickQuery('');
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between bg-[#F6FCFA]/70">
      <div>
        {/* Brand Header */}
        <div className="flex h-[68px] items-center justify-between border-b border-[#E5EFEB] px-4">
          <Link to="/" className="flex items-center overflow-hidden">
            {collapsed && !isMobile ? (
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#5ED6C1] to-[#167F70] text-white font-bold text-sm">
                BH
              </div>
            ) : (
              <BrandLogo size="sm" />
            )}
          </Link>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close sidebar"
              className="rounded-lg p-1.5 text-[#687A76] hover:bg-white hover:text-[#172522]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:flex h-7 w-7 items-center justify-center rounded-lg border border-[#E5EFEB] bg-white text-[#687A76] hover:text-[#172522]"
            >
              {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1 p-3" aria-label="Workspace Navigation">
          {MAIN_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => isMobile && setMobileOpen(false)}
                title={collapsed && !isMobile ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all',
                    isActive
                      ? 'bg-white text-[#172522] shadow-[0_1px_3px_rgba(23,37,34,0.06)] border border-[#E5EFEB]'
                      : 'text-[#687A76] hover:bg-white/70 hover:text-[#172522] border border-transparent',
                    collapsed && !isMobile && 'justify-center px-2'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        isActive ? 'text-[#167F70]' : 'text-[#687A76]'
                      )}
                    />
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom Sidebar */}
      <div className="border-t border-[#E5EFEB] p-3 space-y-2">
        <button
          type="button"
          onClick={() =>
            addToast({
              title: 'Help & Support',
              description: 'Documentation and FastAPI/Supabase integration guides are available in the landing docs.',
              variant: 'info',
            })
          }
          className={cn(
            'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium text-[#687A76] hover:bg-white hover:text-[#172522] transition-colors',
            collapsed && !isMobile && 'justify-center px-2'
          )}
        >
          <HelpCircle className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Help &amp; Support</span>}
        </button>

        {/* User Profile & Account Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setAccountMenuOpen((o) => !o)}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-xl border border-[#E5EFEB] bg-white p-2 text-left transition-colors hover:border-[#A7E9DC]',
              collapsed && !isMobile && 'justify-center p-1.5'
            )}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#DDF8F1] text-xs font-bold text-[#167F70]">
              {displayInitials}
            </div>
            {(!collapsed || isMobile) && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#172522]">{displayName}</p>
                <p className="truncate text-[11px] text-[#687A76]">{displayEmail}</p>
              </div>
            )}
          </button>

          {accountMenuOpen && (
            <div className="absolute bottom-14 left-0 z-30 w-52 rounded-2xl border border-[#E5EFEB] bg-white p-1.5 shadow-xl">
              <Link
                to="/app/settings?tab=profile"
                onClick={() => setAccountMenuOpen(false)}
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#172522] hover:bg-[#F6FCFA]"
              >
                <Settings className="h-3.5 w-3.5 text-[#687A76]" />
                Account Settings
              </Link>
              <Link
                to="/"
                onClick={() => setAccountMenuOpen(false)}
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#172522] hover:bg-[#F6FCFA]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#687A76]" />
                Public Website
              </Link>
              <button
                type="button"
                onClick={handleSidebarSignOut}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#B4323B] hover:bg-[#FDF0F1]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#FAFDFC] text-[#172522]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 border-r border-[#E5EFEB] transition-all duration-200',
          collapsed ? 'w-[76px]' : 'w-[252px]'
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-[#172522]/30 backdrop-blur-[1px]"
          />
          <aside className="relative z-10 h-full w-[264px] border-r border-[#E5EFEB] bg-white shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-3 border-b border-[#E5EFEB] bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5EFEB] bg-white text-[#172522] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#687A76] truncate">
              <Link to="/app" className="hover:text-[#172522] font-medium">
                BugHunter AI
              </Link>
              <span>/</span>
              <span className="truncate font-semibold text-[#172522]">{currentBreadcrumb}</span>
            </nav>
          </div>

          {/* Search & Contextual Actions */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <form onSubmit={handleQuickSearch} className="hidden md:block relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#687A76]" />
              <input
                type="search"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search findings..."
                className="h-9 w-56 rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] pl-8 pr-3 text-xs text-[#172522] placeholder:text-[#687A76] focus:border-[#5ED6C1] focus:bg-white focus:outline-none"
              />
            </form>

            <span className="hidden sm:inline-flex items-center rounded-full border border-[#CBEFE6] bg-[#F6FCFA] px-2.5 py-1 text-[11px] font-medium text-[#167F70]">
              Sample Data Mode
            </span>

            <Link to="/app/new-scan">
              <PrimaryButton size="sm" pill={false}>
                <PlusCircle className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New Scan</span>
                <span className="sm:hidden">Scan</span>
              </PrimaryButton>
            </Link>

            <UserProfileDropdown />
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
