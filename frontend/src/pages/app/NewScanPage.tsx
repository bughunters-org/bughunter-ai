import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Globe,
  Github,
  Monitor,
  Tablet,
  Smartphone,
  MousePointerClick,
  PanelsTopLeft,
  ShieldCheck,
  Accessibility,
  BrainCircuit,
  Play,
  Info,
  AlertCircle,
  LucideIcon,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { TestingCategory, ViewportOption, Scan } from '@/types';
import { TestingModuleCard } from '@/components/ui/Cards';
import { PrimaryButton, SecondaryButton } from '@/components/ui/Buttons';
import { cn } from '@/utils/format';

const MODULES_CONFIG: {
  id: TestingCategory;
  title: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    id: 'functional',
    title: 'Functional Testing',
    description: 'Check broken links, interactions, form submissions, console errors and network failures.',
    icon: MousePointerClick,
  },
  {
    id: 'ui_visual',
    title: 'UI & Visual Testing',
    description: 'Inspect layout alignment, overflow, overlapping elements and responsive consistency.',
    icon: PanelsTopLeft,
  },
  {
    id: 'security',
    title: 'Security Testing',
    description: 'Audit security headers, configuration patterns, and exposed client risks.',
    icon: ShieldCheck,
  },
  {
    id: 'accessibility',
    title: 'Accessibility Testing',
    description: 'Detect missing labels, alt attributes, contrast gaps and keyboard navigation issues.',
    icon: Accessibility,
  },
  {
    id: 'ai_investigation',
    title: 'AI Investigation',
    description: 'Analyze collected evidence to explain probable causes and prepare repair suggestions.',
    icon: BrainCircuit,
  },
];

export const NewScanPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    repositories,
    githubConnected,
    toggleGitHubConnection,
    createDemoScan,
    addToast,
  } = useApp();

  const [websiteUrl, setWebsiteUrl] = useState('');
  const [repoInput, setRepoInput] = useState('');
  const [selectedBranch, setSelectedBranch] = useState('main');
  const [pageLimit, setPageLimit] = useState(25);
  const [crawlDepth, setCrawlDepth] = useState(3);
  const [viewports, setViewports] = useState<ViewportOption[]>(['desktop', 'tablet', 'mobile']);
  const [selectedModules, setSelectedModules] = useState<TestingCategory[]>([
    'functional',
    'ui_visual',
    'security',
    'accessibility',
    'ai_investigation',
  ]);
  const [authorized, setAuthorized] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ url?: string; modules?: string; viewports?: string; auth?: string }>({});

  const toggleViewport = (vp: ViewportOption) => {
    setViewports((prev) =>
      prev.includes(vp) ? prev.filter((item) => item !== vp) : [...prev, vp]
    );
  };

  const toggleModule = (mod: TestingCategory) => {
    setSelectedModules((prev) =>
      prev.includes(mod) ? prev.filter((item) => item !== mod) : [...prev, mod]
    );
  };

  const activeRepo = repositories.find((r) => r.fullName === repoInput);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};

    const trimmedUrl = websiteUrl.trim();
    if (!trimmedUrl) {
      nextErrors.url = 'Please enter a website URL to audit.';
    } else {
      try {
        const parsed = new URL(trimmedUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          nextErrors.url = 'URL must begin with http:// or https://';
        }
      } catch {
        nextErrors.url = 'Please enter a valid URL (e.g., https://example.com).';
      }
    }

    if (viewports.length === 0) {
      nextErrors.viewports = 'Select at least one viewport to test.';
    }
    if (selectedModules.length === 0) {
      nextErrors.modules = 'Select at least one testing module.';
    }
    if (!authorized) {
      nextErrors.auth = 'You must confirm ownership or permission before starting a scan.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    const domain = new URL(trimmedUrl).hostname;
    const scanId = `SCN-${Math.floor(4100 + Math.random() * 899)}`;

    const newScan: Scan = {
      id: scanId,
      websiteUrl: trimmedUrl,
      websiteDomain: domain,
      date: '2026-12-16',
      startedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      pagesTested: 0,
      pagesDiscovered: 12,
      pagesSkipped: 0,
      pageLimit,
      crawlDepth,
      viewports,
      issuesFound: 0,
      status: 'running',
      repoFullName: repoInput.trim() || undefined,
      branch: repoInput.trim() ? selectedBranch : undefined,
      isSample: true,
      modules: MODULES_CONFIG.filter((m) => selectedModules.includes(m.id)).map((m, idx) => ({
        category: m.id,
        label: m.title,
        status: idx === 0 ? 'running' : 'pending',
        progress: idx === 0 ? 15 : 0,
        summary: idx === 0 ? 'Starting simulated module check...' : 'Waiting in queue',
      })),
    };

    setTimeout(() => {
      createDemoScan(newScan);
      setSubmitting(false);
      addToast({
        title: `Simulated audit ${scanId} started`,
        description: 'Demo scan preview launched. Connect FastAPI backend for live target crawling.',
        variant: 'info',
      });
      navigate(`/app/live-scan?scanId=${scanId}`);
    }, 450);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">
          Start a new website scan.
        </h1>
        <p className="mt-1 text-sm text-[#687A76]">
          Enter your website and configure the testing process.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-[#CBEFE6] bg-[#F6FCFA] px-4 py-3 text-xs text-[#172522]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#167F70]" />
        <span>
          <strong>Frontend Preview Notice:</strong> Submitting this form launches a simulated
          audit walkthrough with mock progress events. No external website is crawled until a
          FastAPI scanner backend is connected.
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Website Details */}
        <section className="rounded-[20px] border border-[#E5EFEB] bg-white p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-[#172522]">Website Details</h2>

          <div>
            <label htmlFor="website-url" className="block text-xs font-medium text-[#172522]">
              Website URL <span className="text-[#E45C64]">*</span>
            </label>
            <div className="relative mt-1.5">
              <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687A76]" />
              <input
                id="website-url"
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.com"
                className={cn(
                  'h-11 w-full rounded-xl border bg-white pl-10 pr-4 text-sm text-[#172522] placeholder:text-[#9CB0AC] focus:outline-none',
                  errors.url
                    ? 'border-[#E45C64] focus:border-[#E45C64]'
                    : 'border-[#E5EFEB] focus:border-[#5ED6C1]'
                )}
              />
            </div>
            {errors.url && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#B4323B]">
                <AlertCircle className="h-3.5 w-3.5" />
                {errors.url}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-8">
              <label htmlFor="github-repo" className="block text-xs font-medium text-[#172522]">
                Optional GitHub repository
              </label>
              <div className="relative mt-1.5">
                <Github className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687A76]" />
                <input
                  id="github-repo"
                  type="text"
                  list="sample-repos"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="owner/repository (optional)"
                  className="h-11 w-full rounded-xl border border-[#E5EFEB] bg-white pl-10 pr-4 text-sm text-[#172522] placeholder:text-[#9CB0AC] focus:border-[#5ED6C1] focus:outline-none"
                />
                <datalist id="sample-repos">
                  {repositories.map((r) => (
                    <option key={r.id} value={r.fullName} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="sm:col-span-4">
              <SecondaryButton
                type="button"
                pill={false}
                className="h-11 w-full"
                onClick={() => {
                  toggleGitHubConnection(!githubConnected);
                  if (!githubConnected && !repoInput) {
                    setRepoInput(repositories[0]?.fullName ?? '');
                  }
                }}
              >
                <Github className="h-4 w-4" />
                {githubConnected ? 'GitHub Demo Linked' : 'Connect GitHub'}
              </SecondaryButton>
            </div>
          </div>

          {(githubConnected || repoInput.trim()) && (
            <div className="max-w-xs">
              <label htmlFor="repo-branch" className="block text-xs font-medium text-[#172522]">
                Target Repository Branch
              </label>
              <select
                id="repo-branch"
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] px-3 text-sm text-[#172522] focus:border-[#5ED6C1] focus:outline-none"
              >
                {(activeRepo?.branches ?? ['main', 'staging', 'develop']).map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>

        {/* Scan Configuration */}
        <section className="rounded-[20px] border border-[#E5EFEB] bg-white p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-[#172522]">
            Scan Configuration
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="page-limit" className="block text-xs font-medium text-[#172522]">
                Page limit
              </label>
              <select
                id="page-limit"
                value={pageLimit}
                onChange={(e) => setPageLimit(Number(e.target.value))}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] bg-white px-3 text-sm text-[#172522] focus:border-[#5ED6C1] focus:outline-none"
              >
                <option value={10}>Up to 10 pages</option>
                <option value={25}>Up to 25 pages</option>
                <option value={50}>Up to 50 pages</option>
                <option value={100}>Up to 100 pages</option>
              </select>
            </div>

            <div>
              <label htmlFor="crawl-depth" className="block text-xs font-medium text-[#172522]">
                Maximum crawl depth
              </label>
              <select
                id="crawl-depth"
                value={crawlDepth}
                onChange={(e) => setCrawlDepth(Number(e.target.value))}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] bg-white px-3 text-sm text-[#172522] focus:border-[#5ED6C1] focus:outline-none"
              >
                <option value={1}>Depth 1 (Entry page + direct links)</option>
                <option value={2}>Depth 2</option>
                <option value={3}>Depth 3 (Recommended)</option>
                <option value={4}>Depth 4</option>
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#172522] mb-2">
              Viewport selection (multiple allowed)
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {(
                [
                  { id: 'desktop', label: 'Desktop', dim: '1440 × 900', icon: Monitor },
                  { id: 'tablet', label: 'Tablet', dim: '768 × 1024', icon: Tablet },
                  { id: 'mobile', label: 'Mobile', dim: '375 × 812', icon: Smartphone },
                ] as const
              ).map((vp) => {
                const Icon = vp.icon;
                const active = viewports.includes(vp.id);
                return (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => toggleViewport(vp.id)}
                    aria-pressed={active}
                    className={cn(
                      'flex items-center gap-3 rounded-xl border p-3 text-left transition-all',
                      active
                        ? 'border-[#5ED6C1] bg-[#F6FCFA]'
                        : 'border-[#E5EFEB] bg-white hover:border-[#CBEFE6]'
                    )}
                  >
                    <Icon className={cn('h-4 w-4', active ? 'text-[#167F70]' : 'text-[#687A76]')} />
                    <div>
                      <p className="text-xs font-semibold text-[#172522]">{vp.label}</p>
                      <p className="text-[11px] text-[#687A76]">{vp.dim}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            {errors.viewports && (
              <p className="mt-1.5 text-xs text-[#B4323B]">{errors.viewports}</p>
            )}
          </div>
        </section>

        {/* Five Testing Modules */}
        <section className="rounded-[20px] border border-[#E5EFEB] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#172522]">
                Five Testing Modules
              </h2>
              <p className="text-xs text-[#687A76]">
                All five testing categories are selected by default.
              </p>
            </div>
            <span className="rounded-full bg-[#DDF8F1] px-2.5 py-1 text-xs font-semibold text-[#167F70]">
              {selectedModules.length} / 5 selected
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {MODULES_CONFIG.map((mod) => (
              <TestingModuleCard
                key={mod.id}
                title={mod.title}
                description={mod.description}
                icon={mod.icon}
                selected={selectedModules.includes(mod.id)}
                onToggle={() => toggleModule(mod.id)}
              />
            ))}
          </div>
          {errors.modules && <p className="text-xs text-[#B4323B]">{errors.modules}</p>}
        </section>

        {/* Authorization & Submit */}
        <section className="rounded-[20px] border border-[#E5EFEB] bg-white p-6 space-y-5">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={authorized}
              onChange={(e) => setAuthorized(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#CBD8D5] accent-[#167F70]"
            />
            <span className="text-sm font-medium text-[#172522]">
              I confirm that I own this website or have permission to test it.
            </span>
          </label>
          {errors.auth && (
            <p className="flex items-center gap-1.5 text-xs text-[#B4323B]">
              <AlertCircle className="h-3.5 w-3.5" />
              {errors.auth}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E5EFEB] pt-4">
            <p className="text-xs text-[#687A76]">
              Simulated demo launch — prepares live scan dashboard preview.
            </p>
            <PrimaryButton type="submit" size="lg" loading={submitting}>
              <Play className="h-4 w-4" />
              Start Website Audit
            </PrimaryButton>
          </div>
        </section>
      </form>
    </div>
  );
};
