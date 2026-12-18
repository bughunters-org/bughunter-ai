import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Globe,
  Github,
  Archive,
  FolderUp,
  Monitor,
  Tablet,
  Smartphone,
  MousePointerClick,
  PanelsTopLeft,
  ShieldCheck,
  Accessibility,
  Sparkles,
  Play,
  AlertCircle,
  LucideIcon,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Scan, TestingCategory, ViewportOption } from '@/types';
import { PrimaryButton } from '@/components/ui/Buttons';
import { cn } from '@/utils/format';

const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;
const MAX_FOLDER_BYTES = 150 * 1024 * 1024;

type UploadChoice =
  | { kind: 'zip'; file: File }
  | { kind: 'folder'; files: File[]; folderName: string }
  | null;

function normalizeGitHubRepository(value: string): string | null {
  const trimmed = value.trim().replace(/\.git$/i, '');
  let parts: string[];
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' || parsed.hostname !== 'github.com') return null;
      parts = parsed.pathname.split('/').filter(Boolean);
    } catch {
      return null;
    }
  } else {
    parts = trimmed.split('/').filter(Boolean);
  }

  if (parts.length !== 2 || parts.some((part) => !/^[A-Za-z0-9_.-]+$/.test(part))) {
    return null;
  }
  return `${parts[0]}/${parts[1]}`;
}

async function prepareUploadArchive(choice: UploadChoice): Promise<File> {
  if (!choice) throw new Error('Choose a ZIP archive or project folder first.');
  if (choice.kind === 'zip') {
    if (choice.file.size > MAX_ARCHIVE_BYTES) {
      throw new Error('ZIP archives must be 50 MB or smaller.');
    }
    return choice.file;
  }

  const totalSize = choice.files.reduce((total, file) => total + file.size, 0);
  if (totalSize > MAX_FOLDER_BYTES) {
    throw new Error('Project folders must be 150 MB or smaller before compression.');
  }

  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  for (const file of choice.files) {
    const relativePath = file.webkitRelativePath || file.name;
    const pathParts = relativePath.split('/').filter(Boolean);
    const entryName = pathParts.length > 1 ? pathParts.slice(1).join('/') : file.name;
    zip.file(entryName, file);
  }

  const archive = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 3 },
  });
  if (archive.size > MAX_ARCHIVE_BYTES) {
    throw new Error('The compressed ZIP exceeds the 50 MB upload limit.');
  }
  return new File([archive], `${choice.folderName}.zip`, { type: 'application/zip' });
}

const MODULES_CONFIG: {
  id: TestingCategory;
  title: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    id: 'functional',
    title: 'Functional Testing',
    description: 'Crawl linked pages and report HTTP errors, slow responses, and unavailable same-origin source assets.',
    icon: MousePointerClick,
  },
  {
    id: 'ui_visual',
    title: 'UI & Visual Testing',
    description: 'Check responsive viewport configuration for the selected desktop, tablet, and mobile profiles. This does not render screenshots.',
    icon: PanelsTopLeft,
  },
  {
    id: 'security',
    title: 'Security Testing',
    description: 'Passively inspect HTTP security headers, HTML resources, and source-code patterns. No exploit payloads are sent.',
    icon: ShieldCheck,
  },
  {
    id: 'accessibility',
    title: 'Accessibility Testing',
    description: 'Check HTML titles, language, image alternative text, and form control names.',
    icon: Accessibility,
  },
  {
    id: 'ai_investigation',
    title: 'AI Investigation',
    description: 'Ask the configured NVIDIA NIM model to explain findings and suggest fixes. Requires NVIDIA_API_KEY on the backend.',
    icon: Sparkles,
  },
];

export const NewScanPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    repositories,
    userSettings,
    createScan,
    addToast,
  } = useApp();

  const [targetType, setTargetType] = useState<'website' | 'github' | 'upload'>('website');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [repoInput, setRepoInput] = useState('');
  const [selectedBranch, setSelectedBranch] = useState('');
  const [uploadChoice, setUploadChoice] = useState<UploadChoice>(null);
  const [pageLimit, setPageLimit] = useState(
    userSettings?.defaultScanConfig.pageLimit ?? 25
  );
  const [crawlDepth, setCrawlDepth] = useState(3);
  const [viewports, setViewports] = useState<ViewportOption[]>(
    userSettings?.defaultScanConfig.viewports?.length
      ? userSettings.defaultScanConfig.viewports
      : ['desktop', 'tablet', 'mobile']
  );
  const [selectedModules, setSelectedModules] = useState<TestingCategory[]>(
    userSettings?.defaultScanConfig.modules?.length
      ? (userSettings.defaultScanConfig.modules.filter((m) =>
          ['functional', 'ui_visual', 'security', 'accessibility', 'ai_investigation'].includes(m)
        ) as TestingCategory[])
      : ['functional', 'ui_visual', 'security', 'accessibility', 'ai_investigation']
  );
  const [authorized, setAuthorized] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [errors, setErrors] = useState<{
    url?: string;
    repository?: string;
    upload?: string;
    viewports?: string;
    modules?: string;
    auth?: string;
  }>({});

  const toggleViewport = (vp: ViewportOption) => {
    setViewports((prev) =>
      prev.includes(vp) ? prev.filter((item) => item !== vp) : [...prev, vp]
    );
  };

  const toggleModule = (modId: TestingCategory) => {
    setSelectedModules((prev) =>
      prev.includes(modId) ? prev.filter((item) => item !== modId) : [...prev, modId]
    );
  };

  const normalizedRepo = normalizeGitHubRepository(repoInput);
  const activeRepo = repositories.find((r) => r.fullName === normalizedRepo);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};

    const trimmedUrl = websiteUrl.trim();
    if (targetType === 'website' && !trimmedUrl) {
      nextErrors.url = 'Please enter a website URL to audit.';
    } else if (targetType === 'website') {
      try {
        const parsed = new URL(trimmedUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          nextErrors.url = 'URL must begin with http:// or https://';
        }
      } catch {
        nextErrors.url = 'Please enter a valid URL (e.g., https://example.com).';
      }
    }
    if (targetType === 'github' && !normalizedRepo) {
      nextErrors.repository = 'Enter a public GitHub repository as owner/repository or a GitHub URL.';
    }
    if (targetType === 'upload' && !uploadChoice) {
      nextErrors.upload = 'Choose a ZIP archive or project folder to upload.';
    }

    if (viewports.length === 0) {
      nextErrors.viewports = 'Select at least one viewport to test.';
    }
    if (selectedModules.length === 0) {
      nextErrors.modules = 'Select at least one testing module to run.';
    }
    if (!authorized) {
      nextErrors.auth = 'You must confirm ownership or permission before starting a scan.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    let scan: Scan | null = null;
    try {
      const options = {
        pageLimit: targetType === 'website' ? pageLimit : 100,
        crawlDepth,
        viewports,
        testingModules: {
          functional: selectedModules.includes('functional'),
          visual: selectedModules.includes('ui_visual'),
          security: selectedModules.includes('security'),
          accessibility: selectedModules.includes('accessibility'),
          ai_investigation: selectedModules.includes('ai_investigation'),
        },
      };

      if (targetType === 'website') {
        scan = await createScan({ ...options, targetType: 'website', websiteUrl: trimmedUrl });
      } else if (targetType === 'github') {
        if (!normalizedRepo) throw new Error('Enter a valid public GitHub repository.');
        scan = await createScan({
          ...options,
          targetType: 'github',
          repoFullName: normalizedRepo,
          branch: selectedBranch.trim() || undefined,
        });
      } else {
        setCompressing(uploadChoice?.kind === 'folder');
        const file = await prepareUploadArchive(uploadChoice);
        scan = await createScan({ ...options, targetType: 'upload', file });
      }
    } catch (error) {
      addToast({
        title: 'Could not prepare scan',
        description: error instanceof Error ? error.message : 'An unexpected error occurred.',
        variant: 'error',
      });
    } finally {
      setCompressing(false);
      setSubmitting(false);
    }

    if (scan) {
      addToast({
        title: 'Scan queued',
        description: `The backend has queued a scan for ${scan.websiteDomain}.`,
        variant: 'success',
      });
      navigate(`/app/live-scan?scanId=${scan.id}`);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">
          Start a new scan.
        </h1>
        <p className="mt-1 text-sm text-[#687A76]">
          Choose a website, public GitHub repository, or local project files to analyze.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Scan Source */}
        <section className="rounded-[20px] border border-[#E5EFEB] bg-white p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-[#172522]">Scan Source</h2>
            <p className="mt-1 text-xs text-[#687A76]">
              Source files are inspected statically and are never executed by the backend.
            </p>
          </div>

          <div role="group" aria-label="Scan source" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(
              [
                { id: 'website', label: 'Website URL', icon: Globe },
                { id: 'github', label: 'GitHub repository', icon: Github },
                { id: 'upload', label: 'ZIP or folder', icon: Archive },
              ] as const
            ).map((option) => {
              const Icon = option.icon;
              const active = targetType === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setTargetType(option.id);
                    setErrors({});
                  }}
                  className={cn(
                    'flex h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors',
                    active
                      ? 'border-[#5ED6C1] bg-[#F6FCFA] text-[#167F70]'
                      : 'border-[#E5EFEB] bg-white text-[#687A76] hover:border-[#CBEFE6]'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {option.label}
                </button>
              );
            })}
          </div>

          {targetType === 'website' && (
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
          )}

          {targetType === 'github' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
              <div className="sm:col-span-8">
                <label htmlFor="github-repo" className="block text-xs font-medium text-[#172522]">
                  Public GitHub repository <span className="text-[#E45C64]">*</span>
                </label>
                <div className="relative mt-1.5">
                  <Github className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687A76]" />
                  <input
                    id="github-repo"
                    type="text"
                    list="connected-repos"
                    value={repoInput}
                    onChange={(e) => setRepoInput(e.target.value)}
                    placeholder="owner/repository or GitHub URL"
                    className={cn(
                      'h-11 w-full rounded-xl border bg-white pl-10 pr-4 text-sm text-[#172522] placeholder:text-[#9CB0AC] focus:outline-none',
                      errors.repository
                        ? 'border-[#E45C64] focus:border-[#E45C64]'
                        : 'border-[#E5EFEB] focus:border-[#5ED6C1]'
                    )}
                  />
                  <datalist id="connected-repos">
                    {repositories.map((r) => (
                      <option key={r.id} value={r.fullName} />
                    ))}
                  </datalist>
                </div>
                {errors.repository && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#B4323B]">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {errors.repository}
                  </p>
                )}
              </div>
              <div className="sm:col-span-4">
                <label htmlFor="repo-branch" className="block text-xs font-medium text-[#172522]">
                  Branch (optional)
                </label>
                <input
                  id="repo-branch"
                  type="text"
                  value={selectedBranch}
                  onChange={(e) => setSelectedBranch(e.target.value)}
                  placeholder={activeRepo?.defaultBranch ?? 'Default branch'}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#E5EFEB] bg-white px-3 text-sm text-[#172522] placeholder:text-[#9CB0AC] focus:border-[#5ED6C1] focus:outline-none"
                />
              </div>
              <p className="text-xs text-[#687A76] sm:col-span-12">
                Private repositories require GitHub App authorization, which is not configured.
              </p>
            </div>
          )}

          {targetType === 'upload' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#E5EFEB] p-4 hover:border-[#A7E9DC]">
                  <Archive className="h-5 w-5 shrink-0 text-[#167F70]" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-[#172522]">Choose a ZIP</span>
                    <span className="block truncate text-xs text-[#687A76]">
                      {uploadChoice?.kind === 'zip' ? uploadChoice.file.name : 'Maximum 50 MB'}
                    </span>
                  </span>
                  <input
                    type="file"
                    accept=".zip,application/zip"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      setUploadChoice(file ? { kind: 'zip', file } : null);
                      setErrors((previous) => ({ ...previous, upload: undefined }));
                    }}
                  />
                </label>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#E5EFEB] p-4 hover:border-[#A7E9DC]">
                  <FolderUp className="h-5 w-5 shrink-0 text-[#167F70]" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-[#172522]">Choose a folder</span>
                    <span className="block truncate text-xs text-[#687A76]">
                      {uploadChoice?.kind === 'folder'
                        ? `${uploadChoice.folderName} (${uploadChoice.files.length} files)`
                        : 'Zipped locally in your browser'}
                    </span>
                  </span>
                  <input
                    type="file"
                    multiple
                    className="sr-only"
                    ref={(element) => {
                      element?.setAttribute('webkitdirectory', '');
                      element?.setAttribute('directory', '');
                    }}
                    onChange={(event) => {
                      const files = Array.from(event.currentTarget.files ?? []);
                      const relativePath = files[0]?.webkitRelativePath ?? '';
                      const folderName = relativePath.split('/')[0] || 'project';
                      setUploadChoice(
                        files.length > 0 ? { kind: 'folder', files, folderName } : null
                      );
                      setErrors((previous) => ({ ...previous, upload: undefined }));
                    }}
                  />
                </label>
              </div>
              {errors.upload && (
                <p className="flex items-center gap-1.5 text-xs text-[#B4323B]">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {errors.upload}
                </p>
              )}
              <p className="text-xs text-[#687A76]">
                Source files are inspected statically. Folders up to 150 MB are compressed locally;
                the ZIP upload limit is 50 MB.
              </p>
            </div>
          )}
        </section>

        {/* Scan Configuration */}
        <section className="rounded-[20px] border border-[#E5EFEB] bg-white p-6 space-y-5">
          <h2 className="font-display text-base font-semibold text-[#172522]">
            Scan Configuration
          </h2>

          {targetType === 'website' && (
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
                  <option value={5}>Depth 5 (Maximum)</option>
                </select>
              </div>
            </div>
          )}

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

        {/* Backend Testing Modules */}
        <section className="rounded-[20px] border border-[#E5EFEB] bg-white p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#172522]">
              Backend Testing Modules
            </h2>
            <p className="text-xs text-[#687A76]">
              Select which testing modules to run for this scan.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {MODULES_CONFIG.map((mod) => {
              const active = selectedModules.includes(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => toggleModule(mod.id)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-xl border p-4 text-left transition-all',
                    active
                      ? 'border-[#5ED6C1] bg-[#F6FCFA]'
                      : 'border-[#E5EFEB] bg-white hover:border-[#CBEFE6]'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#172522]">
                      <mod.icon
                        className={cn('h-4 w-4', active ? 'text-[#167F70]' : 'text-[#687A76]')}
                      />
                      {mod.title}
                    </div>
                    <input
                      type="checkbox"
                      checked={active}
                      readOnly
                      tabIndex={-1}
                      aria-hidden="true"
                      className="pointer-events-none h-4 w-4 rounded border-[#CBD8D5] accent-[#167F70]"
                    />
                  </div>
                  <p className="mt-1 text-xs text-[#687A76]">{mod.description}</p>
                </button>
              );
            })}
          </div>
          {errors.modules && (
            <p className="text-xs text-[#B4323B]">{errors.modules}</p>
          )}
        </section>

        {/* Authorization & Submit */}
        <section className="rounded-[20px] border border-[#E5EFEB] bg-white p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={authorized}
                onChange={(e) => setAuthorized(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CBD8D5] accent-[#167F70]"
              />
              <span className="text-sm font-medium text-[#172522]">
                I confirm that I own this target or have permission to scan its website, repository, or files.
              </span>
            </label>
            <PrimaryButton
              type="submit"
              size="sm"
              loading={submitting}
              className="shrink-0 whitespace-nowrap sm:px-5 sm:py-2.5 sm:text-sm sm:gap-2"
            >
              <Play className="h-4 w-4" />
              {compressing ? 'Zipping folder…' : 'Start Scan'}
            </PrimaryButton>
          </div>
          {errors.auth && (
            <p className="flex items-center gap-1.5 text-xs text-[#B4323B]">
              <AlertCircle className="h-3.5 w-3.5" />
              {errors.auth}
            </p>
          )}
        </section>
      </form>
    </div>
  );
};
