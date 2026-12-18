export type TestingCategory = 'ui_visual';

export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type FindingStatus =
  | 'open'
  | 'investigating'
  | 'repair_ready'
  | 'verified'
  | 'dismissed';

export type ScanStatus = 'queued' | 'running' | 'completed' | 'failed';

export type ModuleStatus = 'pending' | 'running' | 'completed' | 'failed';

export type RepairStatus =
  | 'suggested'
  | 'awaiting_approval'
  | 'applied_to_branch'
  | 'testing'
  | 'verified'
  | 'verification_failed'
  | 'rejected';

export type ViewportOption = 'desktop' | 'tablet' | 'mobile';

export interface ScanOptions {
  pageLimit: number;
  crawlDepth: number;
  viewports: ViewportOption[];
  testingModules?: Record<string, boolean>;
}

export type ScanSubmission = ScanOptions & (
  | { targetType: 'website'; websiteUrl: string }
  | { targetType: 'github'; repoFullName: string; branch?: string }
  | { targetType: 'upload'; file: File }
);

export interface ScanPageRecord {
  id: string;
  scanId: string;
  pageUrl: string;
  pageTitle?: string;
  httpStatus?: number;
  status: 'pending' | 'running' | 'tested' | 'skipped' | 'failed';
  loadTimeMs?: number;
  issuesCount: number;
  testedAt?: string;
  screenshots: ScanScreenshotRecord[];
}

export interface ScanActivityEvent {
  id: string;
  message: string;
  kind: 'started' | 'completed' | 'info' | 'warning';
  createdAt: string;
}

export interface ScanScreenshotRecord {
  viewport: ViewportOption;
  url: string;
  baselineScanId?: string;
  baselineUrl?: string;
  diffUrl?: string;
  changedPercent?: number;
}

export interface UserSettings {
  defaultScanConfig: {
    pageLimit?: number;
    viewports?: ViewportOption[];
    modules?: string[];
    geminiModel?: string;
    notificationPrefs?: {
      scanCompletion: boolean;
      criticalFindings: boolean;
      repairApproval: boolean;
      verificationResults: boolean;
    };
  };
  emailNotifications: boolean;
}

export interface ScanModuleProgress {
  category: TestingCategory;
  label: string;
  enabled: boolean;
  status: ModuleStatus;
  progress: number;
  summary: string;
}

export interface Scan {
  id: string;
  targetType: 'website' | 'github' | 'upload';
  websiteUrl: string;
  websiteDomain: string;
  date: string;
  startedAt: string;
  pagesTested: number;
  pagesDiscovered: number;
  pagesSkipped: number;
  pageLimit: number;
  crawlDepth: number;
  viewports: ViewportOption[];
  issuesFound: number;
  status: ScanStatus;
  rawStatus?: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  errorMessage?: string;
  repoFullName?: string;
  branch?: string;
  modules: ScanModuleProgress[];
  isSample?: boolean;
}

export interface DiffLine {
  type: 'context' | 'added' | 'removed';
  oldLine?: number;
  newLine?: number;
  content: string;
}

export interface Finding {
  id: string;
  scanId: string;
  title: string;
  category: TestingCategory;
  severity: Severity;
  pageUrl: string;
  confidence: number;
  status: FindingStatus;
  detectedAt: string;
  description: string;
  confirmedEvidence: {
    summary: string;
    consoleLogs: string[];
    networkInfo?: {
      method: string;
      url: string;
      status: number;
      durationMs: number;
    };
    sourceFile?: string;
    lineNumber?: number;
    screenshotPlaceholderLabel: string;
  };
  aiHypothesis: {
    status: 'completed' | 'pending' | 'needs_source';
    probableCause: string;
    impact: string;
    recommendedSolution: string;
    investigationSteps: string[];
    suggestedCode?: string;
    filePath?: string;
    diffLines?: DiffLine[];
    confidenceNote: string;
  };
  isSample?: boolean;
}

export interface RepairRecord {
  id: string;
  findingId: string;
  findingTitle: string;
  mode: 'prompt' | 'github';
  repository: string;
  originalBranch: string;
  repairBranch: string;
  date: string;
  status: RepairStatus;
  verificationResult: 'Passed' | 'Failed' | 'Pending' | 'Not Run';
  sourceContextAvailable: boolean;
  prUrl?: string;
  filePath?: string;
  patchDiff?: string;
  diffLines?: DiffLine[];
  promptText?: string;
  timeline: {
    timestamp: string;
    label: string;
    detail: string;
    completed: boolean;
  }[];
  testResults?: {
    suite: string;
    passed: number;
    failed: number;
    duration: string;
  }[];
  isSample?: boolean;
}

export interface GitHubRepository {
  id: string;
  fullName: string;
  defaultBranch: string;
  branches: string[];
  lastConnected: string;
  status: 'connected' | 'disconnected' | 'sync_needed';
  permissions: string[];
}

export interface ActivityEvent {
  id: string;
  type:
    | 'scan_completed'
    | 'finding_detected'
    | 'ai_investigation_completed'
    | 'repair_approved'
    | 'verification_completed';
  title: string;
  description: string;
  timestamp: string;
  targetId?: string;
}

export interface UserProfile {
  name: string;
  email: string;
  role: string;
  avatarInitials: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error';
}
