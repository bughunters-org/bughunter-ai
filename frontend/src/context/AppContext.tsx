import React, { createContext, useContext, useState, useCallback } from 'react';
import {
  ActivityEvent,
  Finding,
  FindingStatus,
  GitHubRepository,
  RepairRecord,
  RepairStatus,
  Scan,
  ToastMessage,
  UserProfile,
} from '@/types';
import {
  DEMO_USER,
  SAMPLE_ACTIVITY,
  SAMPLE_FINDINGS,
  SAMPLE_REPAIRS,
  SAMPLE_REPOSITORIES,
  SAMPLE_SCANS,
} from '@/data/mockData';

interface AppContextValue {
  user: UserProfile;
  scans: Scan[];
  findings: Finding[];
  repairs: RepairRecord[];
  repositories: GitHubRepository[];
  activities: ActivityEvent[];
  toasts: ToastMessage[];
  githubConnected: boolean;
  githubAccountHandle: string;
  showEmptyDemoState: boolean;
  setShowEmptyDemoState: (val: boolean) => void;
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  createDemoScan: (scan: Scan) => void;
  updateScan: (scanId: string, updater: (scan: Scan) => Scan) => void;
  updateFindingStatus: (findingId: string, status: FindingStatus) => void;
  regenerateInvestigation: (findingId: string) => void;
  updateRepairStatus: (
    repairId: string,
    status: RepairStatus,
    verificationResult?: RepairRecord['verificationResult'],
    timelineEntry?: { timestamp: string; label: string; detail: string; completed: boolean }
  ) => void;
  createRepairFromFinding: (finding: Finding, mode: 'prompt' | 'github') => RepairRecord;
  toggleGitHubConnection: (connected: boolean) => void;
  toggleRepoConnection: (repoId: string) => void;
  updateUser: (partial: Partial<UserProfile>) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile>(DEMO_USER);
  const [scans, setScans] = useState<Scan[]>(SAMPLE_SCANS);
  const [findings, setFindings] = useState<Finding[]>(SAMPLE_FINDINGS);
  const [repairs, setRepairs] = useState<RepairRecord[]>(SAMPLE_REPAIRS);
  const [repositories, setRepositories] = useState<GitHubRepository[]>(SAMPLE_REPOSITORIES);
  const [activities, setActivities] = useState<ActivityEvent[]>(SAMPLE_ACTIVITY);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [githubConnected, setGithubConnected] = useState<boolean>(false);
  const [githubAccountHandle] = useState<string>('acme-dev (Demo Preview)');
  const [showEmptyDemoState, setShowEmptyDemoState] = useState<boolean>(false);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => {
        dismissToast(id);
      }, 4200);
    },
    [dismissToast]
  );

  const createDemoScan = useCallback((scan: Scan) => {
    setScans((prev) => [scan, ...prev]);
    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        type: 'scan_completed',
        title: `Simulated scan ${scan.id} queued`,
        description: `${scan.websiteDomain} (Frontend demo preview — no live target crawled)`,
        timestamp: 'Just now',
        targetId: scan.id,
      },
      ...prev,
    ]);
  }, []);

  const updateScan = useCallback((scanId: string, updater: (scan: Scan) => Scan) => {
    setScans((prev) => prev.map((s) => (s.id === scanId ? updater(s) : s)));
  }, []);

  const updateFindingStatus = useCallback((findingId: string, status: FindingStatus) => {
    setFindings((prev) => prev.map((f) => (f.id === findingId ? { ...f, status } : f)));
  }, []);

  const regenerateInvestigation = useCallback(
    (findingId: string) => {
      setFindings((prev) =>
        prev.map((f) =>
          f.id === findingId
            ? {
                ...f,
                aiHypothesis: {
                  ...f.aiHypothesis,
                  status: 'completed',
                  confidenceNote:
                    'AI hypothesis refreshed from existing evidence (demo simulation). Verify against source before merging.',
                },
              }
            : f
        )
      );
      addToast({
        title: 'AI investigation refreshed',
        description: `Updated hypothesis for ${findingId} using existing evidence.`,
        variant: 'info',
      });
    },
    [addToast]
  );

  const updateRepairStatus = useCallback(
    (
      repairId: string,
      status: RepairStatus,
      verificationResult?: RepairRecord['verificationResult'],
      timelineEntry?: { timestamp: string; label: string; detail: string; completed: boolean }
    ) => {
      setRepairs((prev) =>
        prev.map((r) => {
          if (r.id !== repairId) return r;
          return {
            ...r,
            status,
            verificationResult: verificationResult ?? r.verificationResult,
            timeline: timelineEntry ? [...r.timeline, timelineEntry] : r.timeline,
          };
        })
      );
    },
    []
  );

  const createRepairFromFinding = useCallback(
    (finding: Finding, mode: 'prompt' | 'github'): RepairRecord => {
      const existing = repairs.find((r) => r.findingId === finding.id && r.mode === mode);
      if (existing) return existing;

      const newRepair: RepairRecord = {
        id: `RPR-${Math.floor(210 + Math.random() * 700)}`,
        findingId: finding.id,
        findingTitle: finding.title,
        mode,
        repository: mode === 'github' ? 'acme-dev/demo-storefront' : 'Prompt-only (no repo branch)',
        originalBranch: mode === 'github' ? 'main' : '—',
        repairBranch:
          mode === 'github'
            ? `bughunter/fix-${finding.id.toLowerCase()}`
            : '—',
        date: '2026-12-16',
        status: mode === 'github' ? 'awaiting_approval' : 'suggested',
        verificationResult: mode === 'github' ? 'Pending' : 'Not Run',
        filePath: finding.aiHypothesis.filePath || finding.confirmedEvidence.sourceFile,
        diffLines: finding.aiHypothesis.diffLines,
        promptText: finding.aiHypothesis.recommendedSolution,
        isSample: true,
        timeline: [
          {
            timestamp: 'Just now',
            label: mode === 'github' ? 'Proposed patch staged' : 'Repair prompt prepared',
            detail:
              mode === 'github'
                ? 'Waiting for explicit developer approval (demo simulation)'
                : 'Ready to copy into coding assistant',
            completed: mode === 'prompt',
          },
        ],
      };
      setRepairs((prev) => [newRepair, ...prev]);
      return newRepair;
    },
    [repairs]
  );

  const toggleGitHubConnection = useCallback(
    (connected: boolean) => {
      setGithubConnected(connected);
      addToast({
        title: connected ? 'Demo GitHub mode enabled' : 'GitHub disconnected',
        description: connected
          ? 'Showing simulated repository connection. Real OAuth requires FastAPI backend integration.'
          : 'Repository access cleared from local preview.',
        variant: connected ? 'info' : 'warning',
      });
    },
    [addToast]
  );

  const toggleRepoConnection = useCallback((repoId: string) => {
    setRepositories((prev) =>
      prev.map((repo) =>
        repo.id === repoId
          ? {
              ...repo,
              status: repo.status === 'connected' ? 'disconnected' : 'connected',
            }
          : repo
      )
    );
  }, []);

  const updateUser = useCallback((partial: Partial<UserProfile>) => {
    setUser((prev) => ({ ...prev, ...partial }));
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        scans,
        findings,
        repairs,
        repositories,
        activities,
        toasts,
        githubConnected,
        githubAccountHandle,
        showEmptyDemoState,
        setShowEmptyDemoState,
        addToast,
        dismissToast,
        createDemoScan,
        updateScan,
        updateFindingStatus,
        regenerateInvestigation,
        updateRepairStatus,
        createRepairFromFinding,
        toggleGitHubConnection,
        toggleRepoConnection,
        updateUser,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
