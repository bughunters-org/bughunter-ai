import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityEvent,
  Finding,
  FindingStatus,
  GitHubRepository,
  RepairRecord,
  RepairStatus,
  Scan,
  ScanSubmission,
  ToastMessage,
  UserProfile,
  UserSettings,
} from '@/types';
import { backendApi } from '@/services/backendApi';
import { useAuth } from '@/context/AuthContext';

interface AppContextValue {
  user: UserProfile;
  scans: Scan[];
  findings: Finding[];
  repairs: RepairRecord[];
  repositories: GitHubRepository[];
  userSettings: UserSettings | null;
  activities: ActivityEvent[];
  toasts: ToastMessage[];
  githubConnected: boolean;
  githubAccountHandle: string;
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  createScan: (scan: ScanSubmission) => Promise<Scan | null>;
  cancelScan: (scanId: string) => Promise<void>;
  deleteScan: (scanId: string) => Promise<void>;
  updateFindingStatus: (findingId: string, status: FindingStatus) => void;
  updateRepairStatus: (
    repairId: string,
    status: RepairStatus,
    verificationResult?: RepairRecord['verificationResult'],
    timelineEntry?: { timestamp: string; label: string; detail: string; completed: boolean }
  ) => void;
  createRepairFromFinding: (
    finding: Finding,
    mode: 'prompt' | 'github'
  ) => Promise<RepairRecord | null>;
  connectRepository: (input: {
    owner: string;
    repoName: string;
    defaultBranch?: string;
  }) => Promise<GitHubRepository | null>;
  deleteRepository: (repoId: string) => Promise<void>;
  toggleGitHubConnection: (connected: boolean) => void;
  toggleRepoConnection: (repoId: string) => void;
  updateUser: (partial: Partial<UserProfile>) => void;
  updateUserSettings: (update: {
    defaultScanConfig?: UserSettings['defaultScanConfig'];
    emailNotifications?: boolean;
  }) => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected backend error occurred.';
}

function toUserProfile(
  profile: ReturnType<typeof useAuth>['profile']
): UserProfile {
  return {
    name: profile?.fullName ?? 'Developer',
    email: profile?.email ?? '',
    role: 'Developer',
    avatarInitials: profile?.initials ?? 'DE',
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, isAuthenticated } = useAuth();
  const [user, setUser] = useState<UserProfile>(() => toUserProfile(profile));
  const [scans, setScans] = useState<Scan[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [repairs, setRepairs] = useState<RepairRecord[]>([]);
  const [repositories, setRepositories] = useState<GitHubRepository[]>([]);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [githubConnected, setGithubConnected] = useState<boolean>(false);
  const backendErrorShown = useRef(false);
  const backendRefreshInFlight = useRef(false);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => dismissToast(id), 4200);
    },
    [dismissToast]
  );

  const reportBackendError = useCallback(
    (error: unknown) => {
      if (backendErrorShown.current) return;
      addToast({
        title: 'Could not load workspace data',
        description: getErrorMessage(error),
        variant: 'error',
      });
      backendErrorShown.current = true;
    },
    [addToast]
  );

  const refreshBackendData = useCallback(async () => {
    if (!isAuthenticated) {
      setScans([]);
      setFindings([]);
      setRepairs([]);
      setRepositories([]);
      setUserSettings(null);
      return;
    }
    if (backendRefreshInFlight.current) return;
    backendRefreshInFlight.current = true;

    try {
      const [nextScans, nextFindings, nextRepairs, nextRepos, nextSettings] = await Promise.all([
        backendApi.listScans(),
        backendApi.listFindings(),
        backendApi.listRepairs(),
        backendApi.listRepositories(),
        backendApi.getSettings().catch(() => null),
      ]);
      setScans(nextScans);
      setFindings(nextFindings);
      setRepairs(nextRepairs);
      setRepositories(nextRepos);
      if (nextSettings) setUserSettings(nextSettings);
      setGithubConnected(nextRepos.length > 0);
      backendErrorShown.current = false;
    } catch (error) {
      reportBackendError(error);
    } finally {
      backendRefreshInFlight.current = false;
    }
  }, [isAuthenticated, reportBackendError]);

  const refreshActiveScanData = useCallback(async () => {
    if (!isAuthenticated || backendRefreshInFlight.current) return;
    backendRefreshInFlight.current = true;

    try {
      const [nextScans, nextFindings] = await Promise.all([
        backendApi.listScans(),
        backendApi.listFindings(),
      ]);
      setScans(nextScans);
      setFindings(nextFindings);
      backendErrorShown.current = false;
    } catch (error) {
      reportBackendError(error);
    } finally {
      backendRefreshInFlight.current = false;
    }
  }, [isAuthenticated, reportBackendError]);

  useEffect(() => {
    void refreshBackendData();
  }, [refreshBackendData]);

  const hasActiveScans = scans.some(
    (scan) => scan.status === 'queued' || scan.status === 'running'
  );

  useEffect(() => {
    if (!isAuthenticated || !hasActiveScans) return;
    const timer = window.setInterval(() => {
      void refreshActiveScanData();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [hasActiveScans, isAuthenticated, refreshActiveScanData]);

  useEffect(() => {
    setUser(toUserProfile(profile));
  }, [profile]);

  const createScan = useCallback(
    async (scan: ScanSubmission): Promise<Scan | null> => {
      try {
        const createdScan = await backendApi.createScan(scan);
        setScans((prev) => [createdScan, ...prev.filter((item) => item.id !== createdScan.id)]);
        return createdScan;
      } catch (error) {
        addToast({
          title: 'Could not start scan',
          description: getErrorMessage(error),
          variant: 'error',
        });
        return null;
      }
    },
    [addToast]
  );

  const cancelScan = useCallback(
    async (scanId: string) => {
      try {
        const updated = await backendApi.cancelScan(scanId);
        setScans((prev) => prev.map((s) => (s.id === scanId ? updated : s)));
        addToast({ title: 'Scan cancelled', variant: 'info' });
      } catch (error) {
        addToast({
          title: 'Could not cancel scan',
          description: getErrorMessage(error),
          variant: 'error',
        });
      }
    },
    [addToast]
  );

  const deleteScan = useCallback(
    async (scanId: string) => {
      try {
        await backendApi.deleteScan(scanId);
        setScans((prev) => prev.filter((s) => s.id !== scanId));
        setFindings((prev) => prev.filter((f) => f.scanId !== scanId));
        addToast({ title: 'Scan deleted', variant: 'success' });
      } catch (error) {
        addToast({
          title: 'Could not delete scan',
          description: getErrorMessage(error),
          variant: 'error',
        });
      }
    },
    [addToast]
  );

  const updateFindingStatus = useCallback(
    async (findingId: string, status: FindingStatus) => {
      try {
        const updatedFinding = await backendApi.updateFinding(findingId, { status });
        setFindings((prev) =>
          prev.map((finding) => (finding.id === findingId ? updatedFinding : finding))
        );
      } catch (error) {
        addToast({
          title: 'Could not update finding',
          description: getErrorMessage(error),
          variant: 'error',
        });
      }
    },
    [addToast]
  );

  const updateRepairStatus = useCallback(
    async (
      repairId: string,
      status: RepairStatus,
      verificationResult?: RepairRecord['verificationResult'],
      timelineEntry?: { timestamp: string; label: string; detail: string; completed: boolean }
    ) => {
      let updatedRepair: RepairRecord;
      try {
        updatedRepair = await backendApi.updateRepair(repairId, {
          status,
          verificationResult,
          timelineNote: timelineEntry?.detail ?? timelineEntry?.label,
        });
      } catch (error) {
        addToast({
          title: 'Could not update repair',
          description: getErrorMessage(error),
          variant: 'error',
        });
        return;
      }

      setRepairs((prev) =>
        prev.map((repair) => (repair.id === repairId ? updatedRepair : repair))
      );
      if (status === 'verified') {
        try {
          const updatedFinding = await backendApi.getFinding(updatedRepair.findingId);
          setFindings((prev) =>
            prev.map((finding) =>
              finding.id === updatedFinding.id ? updatedFinding : finding
            )
          );
        } catch (error) {
          addToast({
            title: 'Repair updated, but finding refresh failed',
            description: getErrorMessage(error),
            variant: 'warning',
          });
        }
      }
    },
    [addToast]
  );

  const createRepairFromFinding = useCallback(
    async (finding: Finding, mode: 'prompt' | 'github'): Promise<RepairRecord | null> => {
      const existing = repairs.find((repair) => repair.findingId === finding.id && repair.mode === mode);
      if (existing) return existing;

      try {
        const defaultRepo = mode === 'github' ? repositories[0] : undefined;
        const repair = await backendApi.createRepair({
          findingId: finding.id,
          mode,
          repositoryId: defaultRepo?.id,
          originalBranch: defaultRepo?.defaultBranch,
          repairBranch:
            mode === 'github' ? `bughunter/fix-${finding.id.slice(0, 8)}` : undefined,
          filePath: finding.aiHypothesis.filePath ?? finding.confirmedEvidence.sourceFile,
        });
        setRepairs((prev) => [repair, ...prev]);
        try {
          const updatedFinding = await backendApi.getFinding(finding.id);
          setFindings((prev) =>
            prev.map((item) => (item.id === finding.id ? updatedFinding : item))
          );
        } catch (error) {
          addToast({
            title: 'Repair created, but finding refresh failed',
            description: getErrorMessage(error),
            variant: 'warning',
          });
        }
        return repair;
      } catch (error) {
        addToast({
          title: 'Could not create repair',
          description: getErrorMessage(error),
          variant: 'error',
        });
        return null;
      }
    },
    [addToast, repairs, repositories]
  );

  const connectRepository = useCallback(
    async (input: { owner: string; repoName: string; defaultBranch?: string }) => {
      try {
        const repo = await backendApi.connectRepository(input);
        setRepositories((prev) => [repo, ...prev.filter((r) => r.id !== repo.id)]);
        setGithubConnected(true);
        addToast({
          title: 'Repository connected',
          description: `${repo.fullName} is now linked.`,
          variant: 'success',
        });
        return repo;
      } catch (error) {
        addToast({
          title: 'Could not connect repository',
          description: getErrorMessage(error),
          variant: 'error',
        });
        return null;
      }
    },
    [addToast]
  );

  const deleteRepository = useCallback(
    async (repoId: string) => {
      try {
        await backendApi.deleteRepository(repoId);
        setRepositories((prev) => {
          const next = prev.filter((r) => r.id !== repoId);
          setGithubConnected(next.length > 0);
          return next;
        });
        addToast({ title: 'Repository removed', variant: 'info' });
      } catch (error) {
        addToast({
          title: 'Could not remove repository',
          description: getErrorMessage(error),
          variant: 'error',
        });
      }
    },
    [addToast]
  );

  const toggleGitHubConnection = useCallback(
    (connected: boolean) => {
      if (!connected) {
        setGithubConnected(false);
        addToast({
          title: 'GitHub disconnected',
          description: 'GitHub repository access is disconnected.',
          variant: 'info',
        });
        return;
      }
      setGithubConnected(repositories.length > 0);
      if (repositories.length === 0) {
        addToast({
          title: 'No repositories connected',
          description: 'Add a repository on the GitHub Integration page to connect.',
          variant: 'info',
        });
      }
    },
    [addToast, repositories.length]
  );

  const toggleRepoConnection = useCallback(
    (repoId: string) => {
      void deleteRepository(repoId);
    },
    [deleteRepository]
  );

  const updateUser = useCallback(
    (partial: Partial<UserProfile>) => {
      setUser((prev) => ({ ...prev, ...partial }));
      if (partial.name) {
        void backendApi.updateProfile({ fullName: partial.name }).catch(() => undefined);
      }
    },
    []
  );

  const updateUserSettings = useCallback(
    async (update: {
      defaultScanConfig?: UserSettings['defaultScanConfig'];
      emailNotifications?: boolean;
    }): Promise<boolean> => {
      try {
        const next = await backendApi.updateSettings(update);
        setUserSettings(next);
        return true;
      } catch (error) {
        addToast({
          title: 'Could not save settings',
          description: getErrorMessage(error),
          variant: 'error',
        });
        return false;
      }
    },
    [addToast]
  );

  const activities = useMemo<ActivityEvent[]>(() => {
    const events: ActivityEvent[] = [];
    scans.slice(0, 4).forEach((scan) => {
      events.push({
        id: `act-scan-${scan.id}`,
        type: 'scan_completed',
        title: `Scan ${scan.status}: ${scan.websiteDomain}`,
        description: `${scan.pagesTested} tested · ${scan.issuesFound} issues found`,
        timestamp: `${scan.date} ${scan.startedAt}`,
        targetId: scan.id,
      });
    });
    findings.slice(0, 4).forEach((finding) => {
      events.push({
        id: `act-finding-${finding.id}`,
        type: 'finding_detected',
        title: finding.title,
        description: `${finding.severity.toUpperCase()} · ${finding.pageUrl}`,
        timestamp: finding.detectedAt.slice(0, 10),
        targetId: finding.id,
      });
    });
    repairs.slice(0, 4).forEach((repair) => {
      events.push({
        id: `act-repair-${repair.id}`,
        type: repair.status === 'verified' ? 'verification_completed' : 'repair_approved',
        title: `Repair ${repair.status.replace('_', ' ')}: ${repair.findingTitle}`,
        description: repair.repository || 'Prompt repair',
        timestamp: repair.date,
        targetId: repair.id,
      });
    });
    return events.slice(0, 8);
  }, [scans, findings, repairs]);

  return (
    <AppContext.Provider
      value={{
        user,
        scans,
        findings,
        repairs,
        repositories,
        userSettings,
        activities,
        toasts,
        githubConnected,
        githubAccountHandle: repositories[0]?.fullName.split('/')[0] ?? '',
        addToast,
        dismissToast,
        createScan,
        cancelScan,
        deleteScan,
        updateFindingStatus,
        updateRepairStatus,
        createRepairFromFinding,
        connectRepository,
        deleteRepository,
        toggleGitHubConnection,
        toggleRepoConnection,
        updateUser,
        updateUserSettings,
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
