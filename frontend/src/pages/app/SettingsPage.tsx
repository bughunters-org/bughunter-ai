import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  User,
  Sparkles,
  Github,
  Sliders,
  Bell,
  Shield,
  Check,
  KeyRound,
  LogOut,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { PrimaryButton, SecondaryButton, DestructiveButton } from '@/components/ui/Buttons';
import { cn } from '@/utils/format';

type SettingsTab =
  | 'profile'
  | 'ai_provider'
  | 'github'
  | 'scan_config'
  | 'notifications'
  | 'security';

const TABS: { id: SettingsTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'ai_provider', label: 'AI Provider', icon: Sparkles },
  { id: 'github', label: 'GitHub', icon: Github },
  { id: 'scan_config', label: 'Scan Configuration', icon: Sliders },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security', icon: Shield },
];

export const SettingsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    user,
    updateUser,
    userSettings,
    updateUserSettings,
    githubConnected,
    toggleGitHubConnection,
    addToast,
  } = useApp();
  const { profile, session, updateProfile, requestPasswordReset, signOut } = useAuth();

  const tabParam = searchParams.get('tab') as SettingsTab | null;
  const validTab = TABS.some((t) => t.id === tabParam) ? (tabParam as SettingsTab) : 'profile';
  const [activeTab, setActiveTab] = useState<SettingsTab>(validTab);

  useEffect(() => {
    if (tabParam && TABS.some((t) => t.id === tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  // Profile state synced from authenticated user
  const [name, setName] = useState(profile?.fullName ?? user.name);
  const [savingProfile, setSavingProfile] = useState(false);
  const email = profile?.email ?? user.email;

  useEffect(() => {
    if (profile?.fullName) {
      setName(profile.fullName);
    }
  }, [profile?.fullName]);

  // AI provider state (never display stored keys)
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-pro');
  const [newApiKey, setNewApiKey] = useState('');
  const [keyConfigured, setKeyConfigured] = useState(false);

  // Scan config defaults
  const [defaultPageLimit, setDefaultPageLimit] = useState('25');
  const [defaultViewports, setDefaultViewports] = useState<string[]>(['desktop', 'mobile']);
  const [defaultModules, setDefaultModules] = useState<string[]>([
    'functional',
    'ui_visual',
    'security',
    'accessibility',
    'ai_investigation',
  ]);

  // Notifications
  const [notifSettings, setNotifSettings] = useState({
    scanCompletion: true,
    criticalFindings: true,
    repairApproval: true,
    verificationResults: true,
  });

  useEffect(() => {
    if (!userSettings) return;
    const cfg = userSettings.defaultScanConfig;
    if (cfg.pageLimit) setDefaultPageLimit(String(cfg.pageLimit));
    if (cfg.viewports && cfg.viewports.length > 0) setDefaultViewports(cfg.viewports);
    if (cfg.modules && cfg.modules.length > 0) setDefaultModules(cfg.modules);
    if (cfg.geminiModel) setGeminiModel(cfg.geminiModel);
    if (cfg.notificationPrefs) setNotifSettings(cfg.notificationPrefs);
  }, [userSettings]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      addToast({ title: 'Full name cannot be empty', variant: 'error' });
      return;
    }
    setSavingProfile(true);
    const res = await updateProfile(name.trim());
    setSavingProfile(false);
    if (res.error) {
      addToast({ title: 'Could not update profile', description: res.error, variant: 'error' });
      return;
    }
    updateUser({ name: name.trim() });
    addToast({ title: 'Account profile updated', variant: 'success' });
  };

  const handleRequestPasswordReset = async () => {
    if (!email) return;
    const res = await requestPasswordReset(email);
    if (res.error) {
      addToast({ title: 'Unable to send reset email', description: res.error, variant: 'error' });
      return;
    }
    addToast({
      title: 'Password reset requested',
      description: 'Check your inbox for a recovery link to update your password.',
      variant: 'info',
    });
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await updateUserSettings({
      defaultScanConfig: {
        ...(userSettings?.defaultScanConfig ?? {}),
        geminiModel,
      },
    });
    if (newApiKey.trim()) {
      setKeyConfigured(true);
      setNewApiKey('');
    }
    if (ok) {
      addToast({
        title: 'AI provider preferences saved',
        description: `Default model set to ${geminiModel}.`,
        variant: 'success',
      });
    }
  };

  const toggleItem = (list: string[], setList: (v: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#172522]">Settings</h1>
        <p className="mt-1 text-sm text-[#687A76]">
          Manage your profile, AI provider configuration, GitHub permissions, and scan defaults.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Settings Navigation */}
        <nav className="lg:col-span-3 space-y-1 rounded-[18px] border border-[#E5EFEB] bg-white p-2.5 h-fit">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setSearchParams({ tab: tab.id });
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition-colors',
                  activeTab === tab.id
                    ? 'bg-[#EDFBF7] text-[#167F70]'
                    : 'text-[#687A76] hover:bg-[#F6FCFA] hover:text-[#172522]'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Settings Panel */}
        <div className="lg:col-span-9 rounded-[20px] border border-[#E5EFEB] bg-white p-6">
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-5 max-w-lg">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#172522]">
                  Account Management &amp; Profile
                </h2>
                <p className="text-xs text-[#687A76]">
                  Update your profile name and review your authenticated BugHunter AI identity.
                </p>
              </div>

              <div className="flex items-center gap-4">
                {profile?.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.fullName}
                    className="h-14 w-14 rounded-2xl object-cover border border-[#E5EFEB]"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#DDF8F1] text-base font-bold text-[#167F70]">
                    {profile?.initials ?? user.avatarInitials}
                  </div>
                )}
                <div>
                  <p className="text-sm font-medium text-[#172522]">
                    {profile?.fullName ?? user.name}
                  </p>
                  <p className="text-xs text-[#687A76] capitalize">
                    Signed in via {profile?.provider ?? 'email'}
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="settings-fullname" className="block text-xs font-medium text-[#172522]">
                  Full Name
                </label>
                <input
                  id="settings-fullname"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] px-3.5 text-sm focus:border-[#5ED6C1] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="settings-email" className="block text-xs font-medium text-[#172522]">
                  Email Address
                </label>
                <input
                  id="settings-email"
                  type="email"
                  value={email}
                  readOnly
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] px-3.5 text-sm text-[#687A76] cursor-not-allowed"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <PrimaryButton type="submit" size="sm" pill={false} loading={savingProfile}>
                  Save Profile
                </PrimaryButton>
                <SecondaryButton
                  type="button"
                  size="sm"
                  pill={false}
                  onClick={handleRequestPasswordReset}
                >
                  Reset Password
                </SecondaryButton>
              </div>
            </form>
          )}

          {activeTab === 'ai_provider' && (
            <form onSubmit={handleSaveApiKey} className="space-y-5 max-w-lg">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#172522]">AI Provider</h2>
                <p className="text-xs text-[#687A76]">
                  Configure Gemini investigation and repair generation preferences.
                </p>
              </div>

              <div className="rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <KeyRound className="h-4 w-4 text-[#167F70]" />
                  <div>
                    <p className="text-xs font-semibold text-[#172522]">API Key Status</p>
                    <p className="text-[11px] text-[#687A76]">
                      {keyConfigured
                        ? 'Configured (write-only; key value is never displayed)'
                        : 'Not configured in local preview'}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-white border border-[#E5EFEB] px-2.5 py-0.5 text-[11px] font-medium text-[#172522]">
                  {keyConfigured ? 'Ready' : 'Unset'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172522]">Gemini Model</label>
                <select
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] bg-white px-3 text-sm focus:border-[#5ED6C1] focus:outline-none"
                >
                  <option value="gemini-2.5-pro">Gemini 2.5 Pro (Investigation &amp; Patches)</option>
                  <option value="gemini-2.5-flash">Gemini 2.5 Flash (Fast Triage)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172522]">
                  Replace Gemini API Key (write-only)
                </label>
                <input
                  type="password"
                  value={newApiKey}
                  onChange={(e) => setNewApiKey(e.target.value)}
                  placeholder="Enter new key to update backend secret..."
                  className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] px-3.5 text-sm focus:border-[#5ED6C1] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[#687A76]">
                  Stored API keys are masked server-side and never returned to the browser.
                </p>
              </div>

              <div className="rounded-xl border border-[#E5EFEB] p-4">
                <p className="text-xs font-semibold text-[#172522]">Usage Information</p>
                <p className="mt-1 text-xs text-[#687A76]">
                  Live token telemetry will populate once connected to your FastAPI backend.
                </p>
              </div>

              <PrimaryButton type="submit" size="sm" pill={false}>
                Save Provider Settings
              </PrimaryButton>
            </form>
          )}

          {activeTab === 'github' && (
            <div className="space-y-5 max-w-lg">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#172522]">GitHub</h2>
                <p className="text-xs text-[#687A76]">
                  Manage connected GitHub account and branch permissions.
                </p>
              </div>

              <div className="rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-4">
                <p className="text-xs font-semibold text-[#172522]">
                  Status: {githubConnected ? 'Demo Preview Connected' : 'Not Connected'}
                </p>
                <p className="mt-1 text-xs text-[#687A76]">
                  Permissions scoped to: Read repository contents, Create repair branches, Open pull
                  requests. Direct pushes to protected default branches are disabled.
                </p>
              </div>

              <div className="flex gap-3">
                {githubConnected ? (
                  <DestructiveButton
                    type="button"
                    size="sm"
                    onClick={() => toggleGitHubConnection(false)}
                  >
                    Disconnect GitHub
                  </DestructiveButton>
                ) : (
                  <PrimaryButton
                    type="button"
                    size="sm"
                    pill={false}
                    onClick={() => toggleGitHubConnection(true)}
                  >
                    Preview Demo GitHub Connection
                  </PrimaryButton>
                )}
              </div>
            </div>
          )}

          {activeTab === 'scan_config' && (
            <div className="space-y-5 max-w-xl">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#172522]">
                  Scan Configuration
                </h2>
                <p className="text-xs text-[#687A76]">
                  Default parameters applied when starting a new website audit.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#172522]">
                  Default Page Limit
                </label>
                <select
                  value={defaultPageLimit}
                  onChange={(e) => setDefaultPageLimit(e.target.value)}
                  className="mt-1.5 h-10 w-full max-w-xs rounded-xl border border-[#E5EFEB] bg-white px-3 text-sm"
                >
                  <option value="10">10 pages</option>
                  <option value="25">25 pages</option>
                  <option value="50">50 pages</option>
                  <option value="100">100 pages</option>
                </select>
              </div>

              <div>
                <p className="text-xs font-medium text-[#172522] mb-2">Default Viewports</p>
                <div className="flex flex-wrap gap-2">
                  {['desktop', 'tablet', 'mobile'].map((vp) => (
                    <button
                      key={vp}
                      type="button"
                      onClick={() => toggleItem(defaultViewports, setDefaultViewports, vp)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium capitalize',
                        defaultViewports.includes(vp)
                          ? 'border-[#5ED6C1] bg-[#EDFBF7] text-[#167F70]'
                          : 'border-[#E5EFEB] bg-white text-[#687A76]'
                      )}
                    >
                      {defaultViewports.includes(vp) && <Check className="h-3 w-3" />}
                      {vp}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-[#172522] mb-2">Default Test Modules</p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'functional', label: 'Functional' },
                    { id: 'ui_visual', label: 'UI & Visual' },
                    { id: 'security', label: 'Security' },
                    { id: 'accessibility', label: 'Accessibility' },
                    { id: 'ai_investigation', label: 'AI Investigation' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggleItem(defaultModules, setDefaultModules, m.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium',
                        defaultModules.includes(m.id)
                          ? 'border-[#5ED6C1] bg-[#EDFBF7] text-[#167F70]'
                          : 'border-[#E5EFEB] bg-white text-[#687A76]'
                      )}
                    >
                      {defaultModules.includes(m.id) && <Check className="h-3 w-3" />}
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <PrimaryButton
                type="button"
                size="sm"
                pill={false}
                onClick={async () => {
                  const ok = await updateUserSettings({
                    defaultScanConfig: {
                      ...(userSettings?.defaultScanConfig ?? {}),
                      pageLimit: Number(defaultPageLimit),
                      viewports: defaultViewports as ('desktop' | 'tablet' | 'mobile')[],
                      modules: defaultModules,
                    },
                  });
                  if (ok) {
                    addToast({ title: 'Default scan configuration saved', variant: 'success' });
                  }
                }}
              >
                Save Defaults
              </PrimaryButton>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-4 max-w-lg">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#172522]">Notifications</h2>
                <p className="text-xs text-[#687A76]">
                  Choose which audit and repair events trigger workspace alerts.
                </p>
              </div>
              {(
                [
                  { key: 'scanCompletion', label: 'Scan completion' },
                  { key: 'criticalFindings', label: 'Critical findings' },
                  { key: 'repairApproval', label: 'Repair approval requests' },
                  { key: 'verificationResults', label: 'Verification results' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between rounded-xl border border-[#E5EFEB] p-3.5 cursor-pointer"
                >
                  <span className="text-sm font-medium text-[#172522]">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={notifSettings[item.key]}
                    onChange={(e) =>
                      setNotifSettings((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#167F70]"
                  />
                </label>
              ))}
              <PrimaryButton
                type="button"
                size="sm"
                pill={false}
                onClick={async () => {
                  const ok = await updateUserSettings({
                    emailNotifications: notifSettings.scanCompletion,
                    defaultScanConfig: {
                      ...(userSettings?.defaultScanConfig ?? {}),
                      notificationPrefs: notifSettings,
                    },
                  });
                  if (ok) {
                    addToast({ title: 'Notification preferences saved', variant: 'success' });
                  }
                }}
              >
                Save Preferences
              </PrimaryButton>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-4 max-w-xl">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#172522]">
                  Security &amp; Session Management
                </h2>
                <p className="text-xs text-[#687A76]">
                  Review active authentication session details, password recovery, and least-privilege
                  boundaries.
                </p>
              </div>

              <div className="rounded-xl border border-[#E5EFEB] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#172522]">
                    Authenticated Session
                  </span>
                  <span className="rounded-full bg-[#EDF9F4] px-2.5 py-0.5 text-[11px] font-medium text-[#167F70]">
                    {session ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="text-xs text-[#687A76]">
                  Provider: <strong className="capitalize text-[#172522]">{profile?.provider ?? 'email'}</strong>
                  {session?.expires_at
                    ? ` · Token expires ${new Date(session.expires_at * 1000).toLocaleString()}`
                    : ''}
                </p>
              </div>

              <div className="rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-4 space-y-2">
                <p className="text-xs font-semibold text-[#172522]">Permission Safeguards</p>
                <ul className="space-y-1.5 text-xs text-[#687A76]">
                  <li>• GitHub OAuth sign-in is strictly identity-only and grants zero repository write access.</li>
                  <li>• Repository repairs require separate GitHub Integration setup and explicit approval.</li>
                  <li>• Backend FastAPI endpoints must verify Supabase JWTs and enforce RLS ownership.</li>
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <SecondaryButton
                  type="button"
                  size="sm"
                  pill={false}
                  onClick={handleRequestPasswordReset}
                >
                  Send Password Reset Email
                </SecondaryButton>
                <DestructiveButton type="button" size="sm" onClick={handleSignOut}>
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </DestructiveButton>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
