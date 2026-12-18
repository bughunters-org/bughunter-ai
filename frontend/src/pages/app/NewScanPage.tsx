import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Globe,
  Github,
  Folder,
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
  Check,
  ChevronDown,
  FileArchive,
  FolderOpen,
  LucideIcon,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Scan, TestingCategory, ViewportOption } from '@/types';
import { PrimaryButton } from '@/components/ui/Buttons';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { cn } from '@/utils/format';

const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;
const MAX_FOLDER_BYTES = 150 * 1024 * 1024;

type UploadChoice =
  | { kind: 'zip'; file: File }
  | { kind: 'folder'; files: File[]; folderName: string }
  | null;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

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

const SOURCE_OPTIONS: {
  id: 'website' | 'github' | 'upload';
  title: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    id: 'website',
    title: 'Website URL',
    description: 'Analyze a live website.',
    icon: Globe,
  },
  {
    id: 'github',
    title: 'GitHub Repository',
    description: 'Analyze repository source code.',
    icon: Github,
  },
  {
    id: 'upload',
    title: 'Local Project',
    description: 'Analyze a ZIP file or project folder.',
    icon: Folder,
  },
];

const VIEWPORT_OPTIONS: {
  id: ViewportOption;
  label: string;
  dim: string;
  icon: LucideIcon;
}[] = [
  { id: 'desktop', label: 'Desktop', dim: '1440 × 900', icon: Monitor },
  { id: 'tablet', label: 'Tablet', dim: '768 × 1024', icon: Tablet },
  { id: 'mobile', label: 'Mobile', dim: '375 × 812', icon: Smartphone },
];

const CORE_MODULES_CONFIG: {
  id: Exclude<TestingCategory, 'ai_investigation'>;
  title: string;
  description: string;
  technicalDetails: string;
  icon: LucideIcon;
}[] = [
  {
    id: 'functional',
    title: 'Functional Testing',
    description: 'Check broken links, HTTP errors, slow responses and unavailable resources.',
    technicalDetails:
      'Crawls linked pages and checks HTTP status codes, response latency, and unavailable same-origin source assets.',
    icon: MousePointerClick,
  },
  {
    id: 'ui_visual',
    title: 'UI & Visual Testing',
    description: 'Render pages at device sizes, capture screenshots, and detect layout overflow.',
    technicalDetails:
      'Website scans render pages in headless Chromium at each selected device size, check horizontal overflow and off-screen controls, capture screenshots, and compare them with the latest completed scan. Screenshots are retained for the first 10 pages. GitHub and uploaded projects receive static source checks only.',
    icon: PanelsTopLeft,
  },
  {
    id: 'security',
    title: 'Security Testing',
    description: 'Inspect security headers and common security configuration issues.',
    technicalDetails:
      'Passively inspects HTTP security headers, HTML resources, and source-code patterns. No exploit payloads are sent.',
    icon: ShieldCheck,
  },
  {
    id: 'accessibility',
    title: 'Accessibility Testing',
    description:
      'Check page titles, image descriptions, form labels and other supported accessibility requirements.',
    technicalDetails:
      'Inspects HTML document titles, language attributes, image alternative text, and form control accessible names.',
    icon: Accessibility,
  },
];

const SectionHeading: React.FC<{
  number: string;
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}> = ({ number, title, subtitle, rightSlot }) => (
  <div className="flex items-start justify-between gap-3">
    <div className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className="mt-0.5 inline-flex h-6 min-w-[28px] shrink-0 items-center justify-center rounded-md border border-[#CBEFE6] bg-[#F6FCFA] px-1.5 font-mono text-[11px] font-semibold text-[#167F70]"
      >
        {number}
      </span>
      <div>
        <h2 className="font-display text-[15px] font-semibold text-[#172522]">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-[#687A76]">{subtitle}</p>}
      </div>
    </div>
    {rightSlot}
  </div>
);

export const NewScanPage: React.FC = () => {
  const navigate = useNavigate();
  const { repositories, userSettings, createScan, addToast } = useApp();

  const [targetType, setTargetType] = useState<'website' | 'github' | 'upload'>('website');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [repoInput, setRepoInput] = useState('');
  const [selectedBranch, setSelectedBranch] = useState('');
  const [uploadChoice, setUploadChoice] = useState<UploadChoice>(null);
  const [pageLimit, setPageLimit] = useState(
    userSettings?.defaultScanConfig.pageLimit ?? 25
  );
  const [crawlDepth, setCrawlDepth] = useState(3);
  const [advancedOpen, setAdvancedOpen] = useState(false);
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
      nextErrors.repository =
        'Enter a public GitHub repository as owner/repository or a GitHub URL.';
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

  // Derived summary values exclusively from existing component state
  const sourceLabel =
    SOURCE_OPTIONS.find((opt) => opt.id === targetType)?.title ?? 'Website URL';

  const folderTotalBytes =
    uploadChoice?.kind === 'folder'
      ? uploadChoice.files.reduce((sum, f) => sum + f.size, 0)
      : 0;

  const targetSummary = (() => {
    if (targetType === 'website') {
      return websiteUrl.trim() || 'No URL entered yet';
    }
    if (targetType === 'github') {
      if (!repoInput.trim()) return 'No repository entered yet';
      const base = normalizedRepo ?? repoInput.trim();
      return selectedBranch.trim() ? `${base} (${selectedBranch.trim()})` : base;
    }
    if (!uploadChoice) return 'No archive or folder selected';
    if (uploadChoice.kind === 'zip') {
      return `${uploadChoice.file.name} (${formatFileSize(uploadChoice.file.size)})`;
    }
    return `${uploadChoice.folderName} (${uploadChoice.files.length} files · ${formatFileSize(
      folderTotalBytes
    )})`;
  })();

  const activeCoreModules = CORE_MODULES_CONFIG.filter((mod) =>
    selectedModules.includes(mod.id)
  );
  const aiInvestigationEnabled = selectedModules.includes('ai_investigation');

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#172522] sm:text-[28px]">
          Start a new scan
        </h1>
        <p className="text-sm text-[#687A76]">
          Select a target, configure device profiles and testing modules, then review and launch.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Left Configuration Column */}
        <div className="space-y-5 lg:col-span-8">
          {/* 01 — Choose your scan source */}
          <section
            aria-labelledby="section-01-heading"
            className="rounded-2xl border border-[#E5EFEB] bg-white p-5 shadow-[0_1px_2px_rgba(23,37,34,0.03)] space-y-4"
          >
            <SectionHeading
              number="01"
              title="Choose your scan source"
              subtitle="Live websites are crawled over HTTP; repositories and local projects are inspected statically without executing code."
              rightSlot={
                <InfoTooltip
                  label="How scan sources are analyzed"
                  content="Website URLs are crawled passively over HTTP/HTML. GitHub repositories and uploaded ZIPs/folders are inspected statically—uploaded source files are never executed."
                />
              }
            />
            <span id="section-01-heading" className="sr-only">
              01 — Choose your scan source
            </span>

            <div
              role="group"
              aria-label="Scan source"
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
            >
              {SOURCE_OPTIONS.map((option) => {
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
                      'group relative flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all duration-150',
                      'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#167F70] focus-visible:ring-offset-2',
                      active
                        ? 'border-[#167F70] bg-[#F6FCFA] shadow-[0_2px_10px_rgba(22,127,112,0.08)]'
                        : 'border-[#E5EFEB] bg-white hover:border-[#A7E9DC] hover:bg-[#FAFDFC]'
                    )}
                  >
                    <div
                      className={cn(
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors',
                        active
                          ? 'border-[#5ED6C1] bg-[#DDF8F1] text-[#167F70]'
                          : 'border-[#E5EFEB] bg-[#F6FCFA] text-[#687A76] group-hover:text-[#172522]'
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1 pr-5">
                      <p className="text-[13px] font-semibold text-[#172522]">{option.title}</p>
                      <p className="mt-0.5 text-xs leading-snug text-[#687A76]">
                        {option.description}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute right-3 top-3 flex h-4 w-4 items-center justify-center rounded-full border transition-colors',
                        active
                          ? 'border-[#167F70] bg-[#167F70] text-white'
                          : 'border-[#CBD8D5] bg-white'
                      )}
                    >
                      {active && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Conditional Source Inputs */}
            <div className="rounded-xl border border-[#E5EFEB] bg-[#FAFDFC] p-4">
              {targetType === 'website' && (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="website-url"
                      className="block text-xs font-semibold text-[#172522]"
                    >
                      Website URL <span className="text-[#E45C64]">*</span>
                    </label>
                    <span className="text-[11px] text-[#687A76]">Live HTTP crawl</span>
                  </div>
                  <div className="relative mt-1.5">
                    <Globe
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687A76]"
                      aria-hidden="true"
                    />
                    <input
                      id="website-url"
                      type="url"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://example.com"
                      aria-invalid={Boolean(errors.url)}
                      aria-describedby={errors.url ? 'website-url-error' : 'website-url-help'}
                      className={cn(
                        'h-11 w-full rounded-xl border bg-white pl-10 pr-4 text-sm text-[#172522] placeholder:text-[#9CB0AC] transition-colors',
                        'focus:outline-none focus:ring-2 focus:ring-[#5ED6C1]/40',
                        errors.url
                          ? 'border-[#E45C64] focus:border-[#E45C64]'
                          : 'border-[#E5EFEB] focus:border-[#167F70]'
                      )}
                    />
                  </div>
                  {errors.url ? (
                    <p
                      id="website-url-error"
                      role="alert"
                      className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#B4323B]"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {errors.url}
                    </p>
                  ) : (
                    <p id="website-url-help" className="mt-1.5 text-[11px] text-[#687A76]">
                      Enter the full starting URL including <span className="font-mono">https://</span>.
                    </p>
                  )}
                </div>
              )}

              {targetType === 'github' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12 sm:items-start">
                    <div className="sm:col-span-8">
                      <label
                        htmlFor="github-repo"
                        className="block text-xs font-semibold text-[#172522]"
                      >
                        Repository <span className="text-[#E45C64]">*</span>
                      </label>
                      <div className="relative mt-1.5">
                        <Github
                          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687A76]"
                          aria-hidden="true"
                        />
                        <input
                          id="github-repo"
                          type="text"
                          list="connected-repos"
                          value={repoInput}
                          onChange={(e) => setRepoInput(e.target.value)}
                          placeholder="owner/repository or https://github.com/owner/repo"
                          aria-invalid={Boolean(errors.repository)}
                          aria-describedby={
                            errors.repository ? 'github-repo-error' : undefined
                          }
                          className={cn(
                            'h-11 w-full rounded-xl border bg-white pl-10 pr-4 text-sm text-[#172522] placeholder:text-[#9CB0AC] transition-colors',
                            'focus:outline-none focus:ring-2 focus:ring-[#5ED6C1]/40',
                            errors.repository
                              ? 'border-[#E45C64] focus:border-[#E45C64]'
                              : 'border-[#E5EFEB] focus:border-[#167F70]'
                          )}
                        />
                        <datalist id="connected-repos">
                          {repositories.map((r) => (
                            <option key={r.id} value={r.fullName} />
                          ))}
                        </datalist>
                      </div>
                      {errors.repository && (
                        <p
                          id="github-repo-error"
                          role="alert"
                          className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#B4323B]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {errors.repository}
                        </p>
                      )}
                    </div>

                    <div className="sm:col-span-4">
                      <label
                        htmlFor="repo-branch"
                        className="block text-xs font-semibold text-[#172522]"
                      >
                        Branch (optional)
                      </label>
                      <input
                        id="repo-branch"
                        type="text"
                        value={selectedBranch}
                        onChange={(e) => setSelectedBranch(e.target.value)}
                        placeholder={activeRepo?.defaultBranch ?? 'Default branch'}
                        className="mt-1.5 h-11 w-full rounded-xl border border-[#E5EFEB] bg-white px-3.5 text-sm text-[#172522] placeholder:text-[#9CB0AC] transition-colors focus:border-[#167F70] focus:outline-none focus:ring-2 focus:ring-[#5ED6C1]/40"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#687A76]">
                    Public repositories are supported for static source-code analysis. Private
                    repositories require repository authorization, which is not currently
                    configured.
                  </p>
                </div>
              )}

              {targetType === 'upload' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label
                      className={cn(
                        'flex min-h-[72px] cursor-pointer items-center gap-3 rounded-xl border bg-white p-3.5 transition-all',
                        'focus-within:ring-2 focus-within:ring-[#167F70] focus-within:ring-offset-1',
                        uploadChoice?.kind === 'zip'
                          ? 'border-[#167F70] bg-[#F6FCFA]'
                          : 'border-[#E5EFEB] hover:border-[#A7E9DC]'
                      )}
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EDFBF7] text-[#167F70]">
                        <Archive className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-[#172522]">
                          Upload ZIP
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-[#687A76]">
                          {uploadChoice?.kind === 'zip'
                            ? 'Click to choose a different ZIP'
                            : 'Maximum 50 MB (.zip)'}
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

                    <label
                      className={cn(
                        'flex min-h-[72px] cursor-pointer items-center gap-3 rounded-xl border bg-white p-3.5 transition-all',
                        'focus-within:ring-2 focus-within:ring-[#167F70] focus-within:ring-offset-1',
                        uploadChoice?.kind === 'folder'
                          ? 'border-[#167F70] bg-[#F6FCFA]'
                          : 'border-[#E5EFEB] hover:border-[#A7E9DC]'
                      )}
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EDFBF7] text-[#167F70]">
                        <FolderUp className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-[#172522]">
                          Select folder
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-[#687A76]">
                          {uploadChoice?.kind === 'folder'
                            ? 'Click to choose a different folder'
                            : 'Up to 150 MB (compressed locally)'}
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

                  {/* Selected archive or folder summary */}
                  {uploadChoice && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-[#CBEFE6] bg-white px-3.5 py-2.5 text-xs">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {uploadChoice.kind === 'zip' ? (
                          <FileArchive className="h-4 w-4 shrink-0 text-[#167F70]" aria-hidden="true" />
                        ) : (
                          <FolderOpen className="h-4 w-4 shrink-0 text-[#167F70]" aria-hidden="true" />
                        )}
                        <span className="truncate font-medium text-[#172522]">
                          {uploadChoice.kind === 'zip'
                            ? uploadChoice.file.name
                            : `${uploadChoice.folderName} (${uploadChoice.files.length} files)`}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-[#687A76]">
                        {uploadChoice.kind === 'zip'
                          ? formatFileSize(uploadChoice.file.size)
                          : formatFileSize(folderTotalBytes)}
                      </span>
                    </div>
                  )}

                  {errors.upload && (
                    <p
                      role="alert"
                      className="flex items-center gap-1.5 text-xs font-medium text-[#B4323B]"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {errors.upload}
                    </p>
                  )}

                  <p className="text-[11px] leading-relaxed text-[#687A76]">
                    Static analysis only — uploaded source files are never executed. Limits: ZIP
                    upload maximum 50 MB; folder selection maximum 150 MB before compression
                    (compressed upload must remain within 50 MB).
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* 02 — Configure your scan */}
          <section
            aria-labelledby="section-02-heading"
            className="rounded-2xl border border-[#E5EFEB] bg-white p-5 shadow-[0_1px_2px_rgba(23,37,34,0.03)] space-y-4"
          >
            <SectionHeading
              number="02"
              title="Configure your scan"
              subtitle="Choose rendered browser sizes and adjust crawl limits."
            />
            <span id="section-02-heading" className="sr-only">
              02 — Configure your scan
            </span>

            {/* Device Profiles */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div>
                  <p className="text-xs font-semibold text-[#172522]">
                    Device Profiles{' '}
                    <span className="font-normal text-[#687A76]">(select one or more)</span>
                  </p>
                  <p className="text-[11px] text-[#687A76]">
                    Website scans render the page at these sizes and capture screenshots.
                  </p>
                </div>
                <span className="rounded-full border border-[#E5EFEB] bg-[#F6FCFA] px-2.5 py-0.5 text-[11px] font-medium text-[#167F70]">
                  {viewports.length} selected
                </span>
              </div>

              <div
                role="group"
                aria-label="Device Profiles"
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
              >
                {VIEWPORT_OPTIONS.map((vp) => {
                  const Icon = vp.icon;
                  const active = viewports.includes(vp.id);
                  return (
                    <button
                      key={vp.id}
                      type="button"
                      onClick={() => toggleViewport(vp.id)}
                      aria-pressed={active}
                      className={cn(
                        'flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-3 text-left transition-all duration-150',
                        'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#167F70] focus-visible:ring-offset-2',
                        active
                          ? 'border-[#167F70] bg-[#F6FCFA] shadow-[0_1px_4px_rgba(22,127,112,0.08)]'
                          : 'border-[#E5EFEB] bg-white hover:border-[#A7E9DC] hover:bg-[#FAFDFC]'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                            active ? 'bg-[#DDF8F1] text-[#167F70]' : 'bg-[#F6FCFA] text-[#687A76]'
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#172522]">{vp.label}</p>
                          <p className="font-mono text-[11px] text-[#687A76]">{vp.dim}</p>
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                          active
                            ? 'border-[#167F70] bg-[#167F70] text-white'
                            : 'border-[#CBD8D5] bg-white'
                        )}
                      >
                        {active && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {errors.viewports && (
                <p
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#B4323B]"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {errors.viewports}
                </p>
              )}
              {targetType !== 'website' && (
                <p className="mt-2 text-[11px] leading-relaxed text-[#687A76]">
                  Browser rendering and screenshots require a live website URL. Repository and
                  uploaded-source visual checks remain static and do not execute project code.
                </p>
              )}
            </div>

            {/* Expandable Advanced Settings for Website Crawling */}
            {targetType === 'website' && (
              <div className="rounded-xl border border-[#E5EFEB] bg-[#FAFDFC]">
                <button
                  type="button"
                  aria-expanded={advancedOpen}
                  aria-controls="advanced-scan-settings"
                  onClick={() => setAdvancedOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left transition-colors hover:bg-[#F6FCFA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#167F70]"
                >
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-[#172522]">
                      Advanced Settings
                    </span>
                    {!advancedOpen && (
                      <p className="mt-0.5 text-[11px] text-[#687A76]">
                        Current: Up to {pageLimit} pages · Depth {crawlDepth}
                      </p>
                    )}
                  </div>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      'h-4 w-4 shrink-0 text-[#687A76] transition-transform duration-150',
                      advancedOpen && 'rotate-180'
                    )}
                  />
                </button>

                {advancedOpen && (
                  <div
                    id="advanced-scan-settings"
                    className="grid grid-cols-1 gap-4 border-t border-[#E5EFEB] p-4 sm:grid-cols-2"
                  >
                    <div>
                      <label
                        htmlFor="page-limit"
                        className="block text-xs font-semibold text-[#172522]"
                      >
                        Page limit
                      </label>
                      <select
                        id="page-limit"
                        value={pageLimit}
                        onChange={(e) => setPageLimit(Number(e.target.value))}
                        className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] bg-white px-3 text-sm text-[#172522] focus:border-[#167F70] focus:outline-none focus:ring-2 focus:ring-[#5ED6C1]/40"
                      >
                        <option value={10}>Up to 10 pages</option>
                        <option value={25}>Up to 25 pages</option>
                        <option value={50}>Up to 50 pages</option>
                        <option value={100}>Up to 100 pages</option>
                      </select>
                      <p className="mt-1 text-[11px] text-[#687A76]">
                        Maximum number of website pages to analyze.
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="crawl-depth"
                        className="block text-xs font-semibold text-[#172522]"
                      >
                        Crawl depth
                      </label>
                      <select
                        id="crawl-depth"
                        value={crawlDepth}
                        onChange={(e) => setCrawlDepth(Number(e.target.value))}
                        className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] bg-white px-3 text-sm text-[#172522] focus:border-[#167F70] focus:outline-none focus:ring-2 focus:ring-[#5ED6C1]/40"
                      >
                        <option value={1}>Depth 1 (Entry page + direct links)</option>
                        <option value={2}>Depth 2</option>
                        <option value={3}>Depth 3 (Recommended)</option>
                        <option value={4}>Depth 4</option>
                        <option value={5}>Depth 5 (Maximum)</option>
                      </select>
                      <p className="mt-1 text-[11px] text-[#687A76]">
                        How far the scan follows links from the starting page.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 03 — Select testing modules */}
          <section
            aria-labelledby="section-03-heading"
            className="rounded-2xl border border-[#E5EFEB] bg-white p-5 shadow-[0_1px_2px_rgba(23,37,34,0.03)] space-y-4"
          >
            <SectionHeading
              number="03"
              title="Testing Modules"
              subtitle="Choose which checks to run against your target."
              rightSlot={
                <span className="rounded-full border border-[#E5EFEB] bg-[#F6FCFA] px-2.5 py-0.5 text-[11px] font-medium text-[#167F70]">
                  {activeCoreModules.length} / {CORE_MODULES_CONFIG.length} active
                </span>
              }
            />
            <span id="section-03-heading" className="sr-only">
              03 — Select testing modules
            </span>

            {/* 2x2 Core Testing Modules Grid */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {CORE_MODULES_CONFIG.map((mod) => {
                const Icon = mod.icon;
                const active = selectedModules.includes(mod.id);
                return (
                  <div
                    key={mod.id}
                    className={cn(
                      'relative rounded-xl border p-4 transition-all duration-150',
                      active
                        ? 'border-[#167F70] bg-[#F6FCFA] shadow-[0_1px_4px_rgba(22,127,112,0.07)]'
                        : 'border-[#E5EFEB] bg-white hover:border-[#A7E9DC] hover:bg-[#FAFDFC]'
                    )}
                  >
                    {/* Full-card accessible checkbox button */}
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={active}
                      aria-label={`${mod.title}: ${mod.description}`}
                      onClick={() => toggleModule(mod.id)}
                      className="absolute inset-0 z-10 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#167F70] focus-visible:ring-offset-2"
                    />

                    <div className="relative z-10 pointer-events-none flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                            active ? 'bg-[#DDF8F1] text-[#167F70]' : 'bg-[#F6FCFA] text-[#687A76]'
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <span className="text-[13px] font-semibold text-[#172522]">
                          {mod.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <div className="pointer-events-auto relative z-20">
                          <InfoTooltip
                            label={`Technical details for ${mod.title}`}
                            content={mod.technicalDetails}
                          />
                        </div>
                        <span
                          aria-hidden="true"
                          className={cn(
                            'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                            active
                              ? 'border-[#167F70] bg-[#167F70] text-white'
                              : 'border-[#CBD8D5] bg-white'
                          )}
                        >
                          {active && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                      </div>
                    </div>

                    <p className="relative z-10 pointer-events-none mt-2 text-xs leading-relaxed text-[#687A76]">
                      {mod.description}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Distinct Optional AI Investigation Card */}
            <div
              className={cn(
                'relative rounded-xl border p-4 transition-all duration-150',
                aiInvestigationEnabled
                  ? 'border-[#5ED6C1] bg-[#EDFBF7]/75 shadow-[0_2px_10px_rgba(94,214,193,0.12)]'
                  : 'border-[#E5EFEB] bg-[#FAFDFC] hover:border-[#A7E9DC]'
              )}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={aiInvestigationEnabled}
                aria-label="AI Investigation (Optional): Understand detected issues and receive AI-generated repair suggestions."
                onClick={() => toggleModule('ai_investigation')}
                className="absolute inset-0 z-10 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#167F70] focus-visible:ring-offset-2"
              />

              <div className="relative z-10 pointer-events-none flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors',
                      aiInvestigationEnabled
                        ? 'bg-[#5ED6C1] text-[#172522]'
                        : 'bg-white border border-[#E5EFEB] text-[#687A76]'
                    )}
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-semibold text-[#172522]">
                        AI Investigation
                      </span>
                      <span className="rounded-full border border-[#CBEFE6] bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#167F70]">
                        Optional Analysis
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#687A76]">
                      Understand detected issues and receive AI-generated repair suggestions.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="pointer-events-auto relative z-20">
                    <InfoTooltip
                      label="Technical details for AI Investigation"
                      content="Asks the configured NVIDIA NIM model on the backend to explain findings and suggest fixes. Requires NVIDIA_API_KEY on the backend."
                    />
                  </div>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                      aiInvestigationEnabled
                        ? 'border-[#167F70] bg-[#167F70] text-white'
                        : 'border-[#CBD8D5] bg-white'
                    )}
                  >
                    {aiInvestigationEnabled && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                </div>
              </div>
            </div>

            {errors.modules && (
              <p
                role="alert"
                className="flex items-center gap-1.5 text-xs font-medium text-[#B4323B]"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {errors.modules}
              </p>
            )}
          </section>
        </div>

        {/* Right Sticky Summary & 04 — Review and start */}
        <aside className="space-y-4 lg:col-span-4 lg:sticky lg:top-24">
          {/* Live Scan Summary */}
          <div className="rounded-2xl border border-[#E5EFEB] bg-white p-5 shadow-[0_1px_2px_rgba(23,37,34,0.03)] space-y-3.5">
            <div className="flex items-center justify-between border-b border-[#E5EFEB] pb-3">
              <h2 className="font-display text-sm font-semibold text-[#172522]">Scan Summary</h2>
              <span className="rounded-full bg-[#F6FCFA] border border-[#E5EFEB] px-2.5 py-0.5 text-[11px] font-medium text-[#167F70]">
                {sourceLabel}
              </span>
            </div>

            <dl className="space-y-2.5 text-xs">
              <div>
                <dt className="text-[11px] font-medium text-[#687A76]">Target</dt>
                <dd className="mt-0.5 truncate font-mono text-xs font-medium text-[#172522]">
                  {targetSummary}
                </dd>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <dt className="text-[11px] font-medium text-[#687A76]">Device Profiles</dt>
                  <dd className="mt-0.5 font-medium text-[#172522]">
                    {viewports.length > 0
                      ? viewports.map((v) => v[0].toUpperCase() + v.slice(1)).join(', ')
                      : 'None'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-[#687A76]">AI Investigation</dt>
                  <dd
                    className={cn(
                      'mt-0.5 font-medium',
                      aiInvestigationEnabled ? 'text-[#167F70]' : 'text-[#687A76]'
                    )}
                  >
                    {aiInvestigationEnabled ? 'Enabled' : 'Disabled'}
                  </dd>
                </div>
              </div>

              {targetType === 'website' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="text-[11px] font-medium text-[#687A76]">Page limit</dt>
                    <dd className="mt-0.5 font-medium text-[#172522]">Up to {pageLimit}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-[#687A76]">Crawl depth</dt>
                    <dd className="mt-0.5 font-medium text-[#172522]">Depth {crawlDepth}</dd>
                  </div>
                </div>
              )}

              <div>
                <dt className="text-[11px] font-medium text-[#687A76]">Testing Modules</dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {activeCoreModules.length > 0 ? (
                    activeCoreModules.map((m) => (
                      <span
                        key={m.id}
                        className="rounded-md border border-[#CBEFE6] bg-[#F6FCFA] px-2 py-0.5 text-[11px] font-medium text-[#172522]"
                      >
                        {m.title.replace(' Testing', '')}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[#B4323B]">None selected</span>
                  )}
                </dd>
              </div>
            </dl>
          </div>

          {/* 04 — Review and start */}
          <section
            aria-labelledby="section-04-heading"
            className="rounded-2xl border border-[#CBEFE6] bg-white p-5 shadow-[0_6px_20px_-8px_rgba(22,127,112,0.14)] space-y-4"
          >
            <SectionHeading number="04" title="Review and start" />
            <span id="section-04-heading" className="sr-only">
              04 — Review and start
            </span>

            <div>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E5EFEB] bg-[#FAFDFC] p-3 transition-colors hover:border-[#A7E9DC]">
                <input
                  type="checkbox"
                  checked={authorized}
                  onChange={(e) => setAuthorized(e.target.checked)}
                  aria-invalid={Boolean(errors.auth)}
                  aria-describedby={errors.auth ? 'auth-confirm-error' : 'auth-confirm-legal'}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CBD8D5] accent-[#167F70] focus:ring-2 focus:ring-[#167F70]"
                />
                <span className="text-xs font-medium leading-relaxed text-[#172522]">
                  I confirm that I own this target or have permission to scan it.
                </span>
              </label>

              <p id="auth-confirm-legal" className="mt-2 text-[11px] leading-relaxed text-[#687A76]">
                Applies to the selected website, repository, or uploaded project files.
              </p>

              {errors.auth && (
                <p
                  id="auth-confirm-error"
                  role="alert"
                  className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#B4323B]"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {errors.auth}
                </p>
              )}
            </div>

            <PrimaryButton
              type="submit"
              size="lg"
              pill={false}
              loading={submitting}
              className="w-full justify-center"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              {compressing ? 'Zipping folder…' : 'Start Scan'}
            </PrimaryButton>
          </section>
        </aside>
      </form>
    </div>
  );
};
