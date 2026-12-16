import {
  DiffLine,
  Finding,
  FindingStatus,
  RepairRecord,
  RepairStatus,
  Scan,
  TestingCategory,
  ViewportOption,
} from '@/types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000').replace(
  /\/$/,
  ''
);

interface ApiScan {
  id: string;
  website_url: string;
  website_domain: string;
  started_at: string;
  completed_at: string | null;
  pages_tested: number;
  pages_discovered: number;
  pages_skipped: number;
  page_limit: number;
  crawl_depth: number;
  viewports: ViewportOption[];
  issues_found: number;
  status: Scan['status'];
  repo_full_name: string | null;
  branch: string | null;
  modules: Scan['modules'];
}

interface ApiFinding {
  id: string;
  scan_id: string;
  title: string;
  category: TestingCategory;
  severity: Finding['severity'];
  page_url: string;
  confidence: number;
  status: FindingStatus;
  detected_at: string;
  description: string;
  confirmed_evidence: {
    summary: string;
    console_logs: string[];
    network_info: {
      method: string;
      url: string;
      status: number;
      duration_ms: number;
    } | null;
    source_file: string | null;
    line_number: number | null;
  };
  ai_hypothesis: {
    status: Finding['aiHypothesis']['status'];
    probable_cause: string;
    impact: string;
    recommended_solution: string;
    investigation_steps: string[];
    suggested_code: string | null;
    file_path: string | null;
    diff_lines: Array<{
      type: DiffLine['type'];
      old_line: number | null;
      new_line: number | null;
      content: string;
    }> | null;
    confidence_note: string;
  };
}

interface ApiRepair {
  id: string;
  finding_id: string;
  finding_title: string;
  mode: RepairRecord['mode'];
  repository: string | null;
  original_branch: string | null;
  repair_branch: string | null;
  created_at: string;
  updated_at: string;
  status: RepairStatus;
  verification_result: RepairRecord['verificationResult'];
  pr_url: string | null;
  file_path: string | null;
  diff_lines: ApiFinding['ai_hypothesis']['diff_lines'];
  prompt_text: string | null;
  timeline: Array<{ timestamp: string; event: string; detail: string }>;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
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

function mapScan(scan: ApiScan): Scan {
  const startedAt = new Date(scan.started_at);
  return {
    id: scan.id,
    websiteUrl: scan.website_url,
    websiteDomain: scan.website_domain,
    date: scan.started_at.slice(0, 10),
    startedAt: Number.isNaN(startedAt.getTime())
      ? scan.started_at
      : startedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    pagesTested: scan.pages_tested,
    pagesDiscovered: scan.pages_discovered,
    pagesSkipped: scan.pages_skipped,
    pageLimit: scan.page_limit,
    crawlDepth: scan.crawl_depth,
    viewports: scan.viewports,
    issuesFound: scan.issues_found,
    status: scan.status,
    repoFullName: scan.repo_full_name ?? undefined,
    branch: scan.branch ?? undefined,
    modules: scan.modules,
  };
}

function mapDiffLines(
  lines: ApiFinding['ai_hypothesis']['diff_lines']
): DiffLine[] | undefined {
  return lines?.map((line) => ({
    type: line.type,
    oldLine: line.old_line ?? undefined,
    newLine: line.new_line ?? undefined,
    content: line.content,
  }));
}

function mapFinding(finding: ApiFinding): Finding {
  return {
    id: finding.id,
    scanId: finding.scan_id,
    title: finding.title,
    category: finding.category,
    severity: finding.severity,
    pageUrl: finding.page_url,
    confidence: finding.confidence,
    status: finding.status,
    detectedAt: finding.detected_at,
    description: finding.description,
    confirmedEvidence: {
      summary: finding.confirmed_evidence.summary,
      consoleLogs: finding.confirmed_evidence.console_logs,
      networkInfo: finding.confirmed_evidence.network_info
        ? {
            method: finding.confirmed_evidence.network_info.method,
            url: finding.confirmed_evidence.network_info.url,
            status: finding.confirmed_evidence.network_info.status,
            durationMs: finding.confirmed_evidence.network_info.duration_ms,
          }
        : undefined,
      sourceFile: finding.confirmed_evidence.source_file ?? undefined,
      lineNumber: finding.confirmed_evidence.line_number ?? undefined,
      screenshotPlaceholderLabel: 'Screenshot capture is not available from the backend.',
    },
    aiHypothesis: {
      status: finding.ai_hypothesis.status,
      probableCause: finding.ai_hypothesis.probable_cause,
      impact: finding.ai_hypothesis.impact,
      recommendedSolution: finding.ai_hypothesis.recommended_solution,
      investigationSteps: finding.ai_hypothesis.investigation_steps,
      suggestedCode: finding.ai_hypothesis.suggested_code ?? undefined,
      filePath: finding.ai_hypothesis.file_path ?? undefined,
      diffLines: mapDiffLines(finding.ai_hypothesis.diff_lines),
      confidenceNote: finding.ai_hypothesis.confidence_note,
    },
  };
}

function mapRepair(repair: ApiRepair): RepairRecord {
  return {
    id: repair.id,
    findingId: repair.finding_id,
    findingTitle: repair.finding_title,
    mode: repair.mode,
    repository: repair.repository ?? '',
    originalBranch: repair.original_branch ?? '',
    repairBranch: repair.repair_branch ?? '',
    date: repair.created_at.slice(0, 10),
    status: repair.status,
    verificationResult: repair.verification_result,
    prUrl: repair.pr_url ?? undefined,
    filePath: repair.file_path ?? undefined,
    diffLines: mapDiffLines(repair.diff_lines),
    promptText: repair.prompt_text ?? undefined,
    timeline: repair.timeline.map((event) => ({
      timestamp: event.timestamp,
      label: event.event.split('_').join(' '),
      detail: event.detail,
      completed: true,
    })),
  };
}

export const backendApi = {
  async listScans(): Promise<Scan[]> {
    return (await request<ApiScan[]>('/api/scans')).map(mapScan);
  },

  async createScan(input: {
    websiteUrl: string;
    pageLimit: number;
    crawlDepth: number;
    viewports: ViewportOption[];
    repoFullName?: string;
    branch?: string;
  }): Promise<Scan> {
    const scan = await request<ApiScan>('/api/scans', {
      method: 'POST',
      body: JSON.stringify({
        website_url: input.websiteUrl,
        page_limit: input.pageLimit,
        crawl_depth: input.crawlDepth,
        viewports: input.viewports,
        repo_full_name: input.repoFullName,
        branch: input.branch,
      }),
    });
    return mapScan(scan);
  },

  async getScan(scanId: string): Promise<Scan> {
    return mapScan(await request<ApiScan>(`/api/scans/${encodeURIComponent(scanId)}`));
  },

  async listFindings(): Promise<Finding[]> {
    return (await request<ApiFinding[]>('/api/findings')).map(mapFinding);
  },

  async getFinding(findingId: string): Promise<Finding> {
    return mapFinding(await request<ApiFinding>(`/api/findings/${encodeURIComponent(findingId)}`));
  },

  async updateFinding(
    findingId: string,
    update: { status?: FindingStatus; recommendedSolution?: string; probableCause?: string }
  ): Promise<Finding> {
    return mapFinding(
      await request<ApiFinding>(`/api/findings/${encodeURIComponent(findingId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: update.status,
          recommended_solution: update.recommendedSolution,
          probable_cause: update.probableCause,
        }),
      })
    );
  },

  async listRepairs(): Promise<RepairRecord[]> {
    return (await request<ApiRepair[]>('/api/repairs')).map(mapRepair);
  },

  async createRepair(input: {
    findingId: string;
    mode: RepairRecord['mode'];
    repository?: string;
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
          mode: input.mode,
          repository: input.repository,
          original_branch: input.originalBranch,
          repair_branch: input.repairBranch,
          file_path: input.filePath,
          prompt_text: input.promptText,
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
          status: update.status,
          verification_result: update.verificationResult,
          timeline_note: update.timelineNote,
        }),
      })
    );
  },
};
