import { authService } from '@/services/authService';
import {
  Finding,
  FindingStatus,
  GitHubRepository,
  RepairRecord,
  RepairStatus,
  Scan,
  ScanModuleProgress,
  ScanPageRecord,
  ScanSubmission,
  TestingCategory,
  UserSettings,
  ViewportOption,
} from '@/types';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  'http://localhost:8000'
).replace(/\/$/, '');

interface ApiScan {
  id: string;
  user_id: string;
  website_url: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  testing_modules: Record<string, boolean>;
  scan_config: {
    target_type?: 'website' | 'github' | 'upload';
    source_name?: string | null;
    page_limit?: number;
    crawl_depth?: number;
    viewports?: ViewportOption[];
    repo_full_name?: string;
    branch?: string;
  };
  pages_discovered: number;
  pages_tested: number;
  pages_skipped: number;
  total_issues: number;
  error_message: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

interface ApiInvestigation {
  id: string;
  finding_id: string;
  probable_cause: string | null;
  impact: string | null;
  recommended_solution: string | null;
  repair_prompt: string | null;
  suggested_code: string | null;
  confidence: number | null;
  model_name: string | null;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  created_at: string;
}

interface ApiFinding {
  id: string;
  scan_id: string;
  page_id: string | null;
  category: 'functional' | 'visual' | 'security' | 'accessibility';
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  title: string;
  description: string;
  affected_url: string;
  element_selector: string | null;
  viewport: ViewportOption | null;
  bounding_box: { x: number; y: number; width: number; height: number } | null;
  evidence: Record<string, unknown> | null;
  detection_source: 'deterministic' | 'ai_recommendation' | null;
  suggested_repair: string | null;
  confidence: number | null;
  status: 'open' | 'investigating' | 'repair_suggested' | 'resolved' | 'false_positive';
  created_at: string;
  updated_at: string;
  latest_investigation: ApiInvestigation | null;
}

export interface ScanStreamEvent {
  id: string | number;
  type:
    | 'scan_started'
    | 'browser_status'
    | 'viewport_started'
    | 'scan_progress'
    | 'finding_detected'
    | 'screenshot_preview'
    | 'scan_completed'
    | 'scan_failed'
    | 'scan_cancelled'
    | string;
  timestamp: string;
  data: Record<string, unknown>;
}

interface ApiRepairHistory {
  id: string;
  repair_id: string;
  action: string;
  previous_status: string | null;
  new_status: string | null;
  verification_result: Record<string, unknown> | null;
  performed_by: string | null;
  created_at: string;
}

interface ApiRepair {
  id: string;
  finding_id: string;
  repository_id: string | null;
  repair_mode: 'prompt' | 'github';
  base_branch: string | null;
  repair_branch: string | null;
  patch_diff: string | null;
  files_changed: string[];
  source_context_available: boolean;
  explanation: string | null;
  status:
  | 'suggested'
  | 'awaiting_approval'
  | 'approved'
  | 'rejected'
  | 'applied'
  | 'testing'
  | 'verified'
  | 'verification_failed'
  | 'partially_verified'
  | 'reverted';
  pull_request_url: string | null;
  created_at: string;
  approved_at: string | null;
  verified_at: string | null;
  finding_title: string | null;
  repository_name: string | null;
  history: ApiRepairHistory[];
}

interface ApiRepository {
  id: string;
  user_id: string;
  github_repo_id: number;
  owner: string;
  repo_name: string;
  repo_url: string;
  default_branch: string | null;
  connected_at: string;
}

interface ApiProfile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

interface ApiUserSettings {
  user_id: string;
  default_scan_config: Record<string, unknown>;
  email_notifications: boolean;
  created_at: string;
  updated_at: string;
}

interface ApiScanPage {
  id: string;
  scan_id: string;
  page_url: string;
  page_title: string | null;
  http_status: number | null;
  status: 'pending' | 'running' | 'tested' | 'skipped' | 'failed';
  load_time_ms: number | null;
  issues_count: number;
  tested_at: string | null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await authService.getAccessToken();
  const isFormData = init?.body instanceof FormData;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      ...(init?.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail =
      body && typeof body === 'object' && 'detail' in body
        ? String(body.detail)
        : response.statusText;
    throw new Error(detail || `Backend request failed (${response.status})`);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function mapModules(scan: ApiScan): ScanModuleProgress[] {
  const unit =
    scan.scan_config.target_type === 'website' || !scan.scan_config.target_type
      ? 'pages'
      : 'files';
  const modDefs: Array<{ key: string; category: TestingCategory; label: string }> = [
    { key: 'functional', category: 'functional', label: 'Functional Testing' },
    { key: 'visual', category: 'ui_visual', label: 'UI & Visual Testing' },
    { key: 'security', category: 'security', label: 'Security Testing' },
    { key: 'accessibility', category: 'accessibility', label: 'Accessibility Testing' },
    { key: 'ai_investigation', category: 'ai_investigation', label: 'AI Investigation' },
  ];

  const moduleStatus: ScanModuleProgress['status'] =
    scan.status === 'completed'
      ? 'completed'
      : scan.status === 'failed' || scan.status === 'cancelled'
        ? 'failed'
        : scan.status === 'running'
          ? 'running'
          : 'pending';

  return modDefs
    .filter((d) => scan.testing_modules[d.key] !== false)
    .map((d) => ({
      category: d.category,
      label: d.label,
      status: moduleStatus,
      progress: scan.status === 'completed' ? 100 : scan.progress,
      summary:
        scan.status === 'completed'
          ? `Completed across ${scan.pages_tested} ${unit}`
          : scan.status === 'failed'
            ? scan.error_message
              ? 'Stopped due to scan error'
              : 'Scan failed'
            : scan.status === 'cancelled'
              ? 'Scan cancelled'
              : `Analyzed ${scan.pages_tested} ${unit}`,
    }));
}

function mapScan(scan: ApiScan): Scan {
  const startedRaw = scan.started_at ?? scan.created_at;
  const startedDate = new Date(startedRaw);
  const targetType = scan.scan_config.target_type ?? 'website';
  const sourceName =
    scan.scan_config.source_name ??
    scan.scan_config.repo_full_name ??
    undefined;
  let domain = scan.website_url;
  try {
    domain = new URL(scan.website_url).hostname;
  } catch {
    // keep raw string
  }
  if (targetType !== 'website' && sourceName) {
    domain = sourceName;
  }

  return {
    id: scan.id,
    targetType,
    websiteUrl:
      targetType === 'upload' && sourceName
        ? `Uploaded source: ${sourceName}`
        : scan.website_url,
    websiteDomain: domain,
    date: startedRaw.slice(0, 10),
    startedAt: Number.isNaN(startedDate.getTime())
      ? startedRaw
      : startedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    pagesTested: scan.pages_tested,
    pagesDiscovered: scan.pages_discovered,
    pagesSkipped: scan.pages_skipped,
    pageLimit: scan.scan_config.page_limit ?? 20,
    crawlDepth: scan.scan_config.crawl_depth ?? 2,
    viewports: scan.scan_config.viewports ?? ['desktop', 'tablet', 'mobile'],
    issuesFound: scan.total_issues,
    status: scan.status === 'cancelled' ? 'failed' : scan.status,
    rawStatus: scan.status,
    errorMessage: scan.error_message ?? undefined,
    repoFullName: scan.scan_config.repo_full_name,
    branch: scan.scan_config.branch,
    modules: mapModules(scan),
  };
}

function toFrontendCategory(cat: ApiFinding['category']): TestingCategory {
  return cat === 'visual' ? 'ui_visual' : cat;
}

function toFrontendFindingStatus(status: ApiFinding['status']): FindingStatus {
  if (status === 'repair_suggested') return 'repair_ready';
  if (status === 'resolved') return 'verified';
  if (status === 'false_positive') return 'dismissed';
  return status;
}

function toBackendFindingStatus(status: FindingStatus): ApiFinding['status'] {
  if (status === 'repair_ready') return 'repair_suggested';
  if (status === 'verified') return 'resolved';
  if (status === 'dismissed') return 'false_positive';
  return status;
}

function mapFinding(finding: ApiFinding): Finding {
  const inv = finding.latest_investigation;
  const isAiRec = finding.detection_source === 'ai_recommendation';
  const evidenceLogs = [
    ...(finding.element_selector ? [`Selector: ${finding.element_selector}`] : []),
    ...(finding.viewport ? [`Viewport: ${finding.viewport}`] : []),
    ...(finding.bounding_box
      ? [
          `Bounding Box: x=${Math.round(finding.bounding_box.x)}, y=${Math.round(finding.bounding_box.y)}, w=${Math.round(finding.bounding_box.width)}, h=${Math.round(finding.bounding_box.height)}`,
        ]
      : []),
  ];
  return {
    id: finding.id,
    scanId: finding.scan_id,
    title: finding.title,
    category: toFrontendCategory(finding.category),
    severity: finding.severity === 'info' ? 'low' : finding.severity,
    pageUrl: finding.affected_url,
    confidence: Math.round(finding.confidence ?? inv?.confidence ?? 0),
    status: toFrontendFindingStatus(finding.status),
    detectedAt: finding.created_at,
    description: finding.description,
    viewport: finding.viewport ?? undefined,
    boundingBox: finding.bounding_box ?? undefined,
    detectionSource: finding.detection_source ?? undefined,
    suggestedRepair: finding.suggested_repair ?? undefined,
    evidenceDetails: finding.evidence ?? undefined,
    confirmedEvidence: {
      summary: finding.description,
      consoleLogs: evidenceLogs,
      screenshotPlaceholderLabel: finding.viewport
        ? `Temporary ${finding.viewport} audit capture (${finding.element_selector ?? 'page'})`
        : 'Temporary screenshot capture (not permanently stored in Supabase).',
    },
    aiHypothesis: {
      status:
        inv?.status === 'completed'
          ? 'completed'
          : inv?.status === 'failed'
            ? 'needs_source'
            : 'pending',
      probableCause:
        inv?.probable_cause ??
        (isAiRec
          ? 'Subjective AI usability observation from viewport visual analysis.'
          : 'AI investigation not generated yet.'),
      impact: inv?.impact ?? 'Review affected page and severity to assess user impact.',
      recommendedSolution:
        inv?.recommended_solution ??
        finding.suggested_repair ??
        'Run AI investigation to generate repair guidance.',
      investigationSteps: [`Inspected ${finding.affected_url}`],
      suggestedCode: inv?.suggested_code ?? finding.suggested_repair ?? undefined,
      confidenceNote: inv?.model_name
        ? `Generated by ${inv.model_name}`
        : isAiRec
          ? 'AI UX Recommendation'
          : 'Pending investigation.',
    },
  };
}

function toFrontendRepairStatus(status: ApiRepair['status']): RepairStatus {
  if (status === 'approved' || status === 'applied') return 'applied_to_branch';
  if (status === 'partially_verified') return 'testing';
  if (status === 'reverted') return 'rejected';
  return status;
}

function toBackendRepairStatus(status: RepairStatus): ApiRepair['status'] {
  if (status === 'applied_to_branch') return 'applied';
  return status;
}

function mapRepair(repair: ApiRepair): RepairRecord {
  const verificationResult: RepairRecord['verificationResult'] =
    repair.status === 'verified'
      ? 'Passed'
      : repair.status === 'verification_failed'
        ? 'Failed'
        : repair.status === 'testing' || repair.status === 'awaiting_approval'
          ? 'Pending'
          : 'Not Run';

  return {
    id: repair.id,
    findingId: repair.finding_id,
    findingTitle: repair.finding_title ?? repair.finding_id,
    mode: repair.repair_mode,
    repository: repair.repository_name ?? '',
    originalBranch: repair.base_branch ?? '',
    repairBranch: repair.repair_branch ?? '',
    date: repair.created_at.slice(0, 10),
    status: toFrontendRepairStatus(repair.status),
    verificationResult,
    sourceContextAvailable: repair.source_context_available,
    prUrl: repair.pull_request_url ?? undefined,
    filePath: repair.source_context_available ? repair.files_changed[0] : undefined,
    patchDiff: repair.source_context_available ? repair.patch_diff ?? undefined : undefined,
    promptText: repair.explanation ?? undefined,
    timeline: repair.history.map((h) => ({
      timestamp: h.created_at,
      label: h.action.split('_').join(' '),
      detail: h.new_status ? `Status: ${h.new_status}` : h.action,
      completed: true,
    })),
  };
}

function mapRepository(repo: ApiRepository): GitHubRepository {
  return {
    id: repo.id,
    fullName: `${repo.owner}/${repo.repo_name}`,
    defaultBranch: repo.default_branch ?? 'main',
    branches: [repo.default_branch ?? 'main'],
    lastConnected: repo.connected_at.slice(0, 10),
    status: 'connected',
    permissions: ['Read repository contents', 'Create repair branches', 'Open pull requests'],
  };
}

function mapScanPage(page: ApiScanPage): ScanPageRecord {
  return {
    id: page.id,
    scanId: page.scan_id,
    pageUrl: page.page_url,
    pageTitle: page.page_title ?? undefined,
    httpStatus: page.http_status ?? undefined,
    status: page.status,
    loadTimeMs: page.load_time_ms ?? undefined,
    issuesCount: page.issues_count,
    testedAt: page.tested_at ?? undefined,
  };
}

function mapUserSettings(settings: ApiUserSettings): UserSettings {
  return {
    defaultScanConfig: (settings.default_scan_config ?? {}) as UserSettings['defaultScanConfig'],
    emailNotifications: settings.email_notifications,
  };
}

export const backendApi = {
  async getProfile(): Promise<ApiProfile> {
    return request<ApiProfile>('/api/profile');
  },

  async updateProfile(update: { fullName?: string; avatarUrl?: string }): Promise<ApiProfile> {
    return request<ApiProfile>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        full_name: update.fullName,
        avatar_url: update.avatarUrl,
      }),
    });
  },

  async getSettings(): Promise<UserSettings> {
    return mapUserSettings(await request<ApiUserSettings>('/api/settings'));
  },

  async updateSettings(update: {
    defaultScanConfig?: UserSettings['defaultScanConfig'];
    emailNotifications?: boolean;
  }): Promise<UserSettings> {
    return mapUserSettings(
      await request<ApiUserSettings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          default_scan_config: update.defaultScanConfig,
          email_notifications: update.emailNotifications,
        }),
      })
    );
  },

  async listScans(): Promise<Scan[]> {
    return (await request<ApiScan[]>('/api/scans')).map(mapScan);
  },

  async createScan(input: ScanSubmission): Promise<Scan> {
    if (input.targetType === 'upload') {
      const body = new FormData();
      body.set('file', input.file);
      body.set('authorized', 'true');
      body.set('page_limit', String(input.pageLimit));
      body.set('crawl_depth', String(input.crawlDepth));
      body.set('viewports', input.viewports.join(','));
      const modules = input.testingModules ?? {
        functional: true,
        visual: true,
        security: true,
        accessibility: true,
        ai_investigation: true,
      };
      body.set('functional', String(modules.functional !== false));
      body.set('visual', String(modules.visual !== false));
      body.set('security', String(modules.security !== false));
      body.set('accessibility', String(modules.accessibility !== false));
      body.set('ai_investigation', String(modules.ai_investigation !== false));

      const scan = await request<ApiScan>('/api/scans/upload', {
        method: 'POST',
        body,
      });
      return mapScan(scan);
    }

    const isGitHub = input.targetType === 'github';
    const scan = await request<ApiScan>('/api/scans', {
      method: 'POST',
      body: JSON.stringify({
        website_url: isGitHub
          ? `https://github.com/${input.repoFullName}`
          : input.websiteUrl,
        target_type: input.targetType,
        source_name: isGitHub ? input.repoFullName : undefined,
        page_limit: input.pageLimit,
        crawl_depth: input.crawlDepth,
        viewports: input.viewports,
        repo_full_name: isGitHub ? input.repoFullName : undefined,
        branch: isGitHub ? input.branch : undefined,
        authorized: true,
        testing_modules: input.testingModules ?? {
          functional: true,
          visual: true,
          security: true,
          accessibility: true,
          ai_investigation: true,
        },
      }),
    });
    return mapScan(scan);
  },

  async getScan(scanId: string): Promise<Scan> {
    return mapScan(await request<ApiScan>(`/api/scans/${encodeURIComponent(scanId)}`));
  },

  async cancelScan(scanId: string): Promise<Scan> {
    return mapScan(
      await request<ApiScan>(`/api/scans/${encodeURIComponent(scanId)}/cancel`, {
        method: 'POST',
      })
    );
  },

  async deleteScan(scanId: string): Promise<void> {
    await request<void>(`/api/scans/${encodeURIComponent(scanId)}`, {
      method: 'DELETE',
    });
  },

  async listScanPages(scanId: string): Promise<ScanPageRecord[]> {
    return (
      await request<ApiScanPage[]>(`/api/scans/${encodeURIComponent(scanId)}/pages`)
    ).map(mapScanPage);
  },

  async listFindings(): Promise<Finding[]> {
    return (await request<ApiFinding[]>('/api/findings')).map(mapFinding);
  },

  async getFinding(findingId: string): Promise<Finding> {
    return mapFinding(await request<ApiFinding>(`/api/findings/${encodeURIComponent(findingId)}`));
  },

  async updateFinding(
    findingId: string,
    update: { status?: FindingStatus }
  ): Promise<Finding> {
    return mapFinding(
      await request<ApiFinding>(`/api/findings/${encodeURIComponent(findingId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: update.status ? toBackendFindingStatus(update.status) : undefined,
        }),
      })
    );
  },

  async createInvestigation(
    findingId: string,
    _input?: {
      probableCause?: string;
      impact?: string;
      recommendedSolution?: string;
      repairPrompt?: string;
    }
  ): Promise<ApiInvestigation> {
    return request<ApiInvestigation>(
      `/api/findings/${encodeURIComponent(findingId)}/investigate`,
      {
        method: 'POST',
      }
    );
  },

  async listRepositories(): Promise<GitHubRepository[]> {
    return (await request<ApiRepository[]>('/api/repositories')).map(mapRepository);
  },

  async connectRepository(input: {
    owner: string;
    repoName: string;
    defaultBranch?: string;
  }): Promise<GitHubRepository> {
    const slug = `${input.owner}/${input.repoName}`.toLowerCase();
    let hash = 0;
    for (let i = 0; i < slug.length; i += 1) {
      hash = (hash * 31 + slug.charCodeAt(i)) % 2147483647;
    }
    const githubRepoId = Math.max(1, Math.abs(hash));
    return mapRepository(
      await request<ApiRepository>('/api/repositories', {
        method: 'POST',
        body: JSON.stringify({
          github_repo_id: githubRepoId,
          owner: input.owner,
          repo_name: input.repoName,
          repo_url: `https://github.com/${input.owner}/${input.repoName}`,
          default_branch: input.defaultBranch || 'main',
        }),
      })
    );
  },

  async deleteRepository(repoId: string): Promise<void> {
    await request<void>(`/api/repositories/${encodeURIComponent(repoId)}`, {
      method: 'DELETE',
    });
  },

  async listRepairs(): Promise<RepairRecord[]> {
    return (await request<ApiRepair[]>('/api/repairs')).map(mapRepair);
  },

  async createRepair(input: {
    findingId: string;
    mode: RepairRecord['mode'];
    repositoryId?: string;
    originalBranch?: string;
    repairBranch?: string;
    filePath?: string;
    promptText?: string;
  }): Promise<RepairRecord> {
    return mapRepair(
      await request<ApiRepair>('/api/repairs', {
        method: 'POST',
        body: JSON.stringify({
          finding_id: input.findingId,
          repository_id: input.repositoryId,
          repair_mode: input.mode,
          base_branch: input.originalBranch,
          repair_branch: input.repairBranch,
          files_changed: input.filePath ? [input.filePath] : [],
          explanation: input.promptText,
        }),
      })
    );
  },

  async updateRepair(
    repairId: string,
    update: {
      status?: RepairStatus;
      verificationResult?: RepairRecord['verificationResult'];
      timelineNote?: string;
    }
  ): Promise<RepairRecord> {
    return mapRepair(
      await request<ApiRepair>(`/api/repairs/${encodeURIComponent(repairId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: update.status ? toBackendRepairStatus(update.status) : undefined,
          verification_result: update.verificationResult
            ? { result: update.verificationResult }
            : undefined,
          action: update.timelineNote,
        }),
      })
    );
  },

  async fetchTemporaryScreenshotObjectUrl(
    scanId: string,
    viewport: ViewportOption
  ): Promise<string | null> {
    const token = await authService.getAccessToken();
    const response = await fetch(
      `${API_BASE_URL}/api/scans/${encodeURIComponent(scanId)}/screenshots/${encodeURIComponent(viewport)}`,
      {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      }
    );
    if (!response.ok) return null;
    const blob = await response.blob();
    return URL.createObjectURL(blob);
  },

  async subscribeScanEvents(
    scanId: string,
    onEvent: (event: ScanStreamEvent) => void,
    signal: AbortSignal,
    onFallback?: () => void
  ): Promise<void> {
    try {
      const token = await authService.getAccessToken();
      const response = await fetch(
        `${API_BASE_URL}/api/scans/${encodeURIComponent(scanId)}/events`,
        {
          headers: {
            Accept: 'text/event-stream',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          signal,
        }
      );
      if (!response.ok || !response.body) {
        onFallback?.();
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let boundary = buffer.indexOf('\n\n');
        while (boundary !== -1) {
          const rawBlock = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          boundary = buffer.indexOf('\n\n');

          const dataLines: string[] = [];
          for (const line of rawBlock.split(/\r?\n/)) {
            if (!line || line.startsWith(':')) continue;
            if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trimStart());
            }
          }
          if (dataLines.length > 0) {
            try {
              const parsed = JSON.parse(dataLines.join('\n')) as ScanStreamEvent;
              onEvent(parsed);
            } catch {
              // ignore malformed keepalive/partial event
            }
          }
        }
      }
    } catch {
      if (!signal.aborted) {
        onFallback?.();
      }
    }
  },
};
