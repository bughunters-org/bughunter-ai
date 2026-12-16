import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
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
  ViewportOption,
} from '@/types';
import { backendApi } from '@/services/backendApi';
import { useAuth } from '@/context/AuthContext';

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
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  createScan: (scan: {
    websiteUrl: string;
    pageLimit: number;
    crawlDepth: number;
    viewports: ViewportOption[];
    repoFullName?: string;
    branch?: string;
  }) => Promise<Scan | null>;
  updateFindingStatus: (findingId: string, status: FindingStatus) => void;
  regenerateInvestigation: (findingId: string) => void;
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
  toggleGitHubConnection: (connected: boolean) => void;
  toggleRepoConnection: (repoId: string) => void;
  updateUser: (partial: Partial<UserProfile>) => void;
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
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [githubConnected, setGithubConnected] = useState<boolean>(false);
  const backendErrorShown = useRef(false);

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

  const refreshBackendData = useCallback(async () => {
    if (!isAuthenticated) {
      setScans([]);
      setFindings([]);
      setRepairs([]);
      setRepositories([]);
      return;
    }

    try {
      const [nextScans, nextFindings, nextRepairs, nextRepos] = await Promise.all([
        backendApi.listScans(),
        backendApi.listFindings(),
        backendApi.listRepairs(),
        backendApi.listRepositories(),
      ]);
      setScans(nextScans);
      setFindings(nextFindings);
      setRepairs(nextRepairs);
      setRepositories(nextRepos);
      setGithubConnected(nextRepos.length > 0);
      backendErrorShown.current = false;
    } catch (error) {
      if (!backendErrorShown.current) {
        addToast({
          title: 'Could not load workspace data',
          description: getErrorMessage(error),
          variant: 'error',
        });
        backendErrorShown.current = true;
      }
    }
  }, [addToast, isAuthenticated]);

  useEffect(() => {
    void refreshBackendData();
  }, [refreshBackendData]);

  useEffect(() => {
    if (!scans.some((scan) => scan.status === 'queued' || scan.status === 'running')) return;
    const timer = window.setInterval(() => {
      void refreshBackendData();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [scans, refreshBackendData]);

  useEffect(() => {
    setUser(toUserProfile(profile));
  }, [profile]);

  const createScan = useCallback(
    async (scan: {
      websiteUrl: string;
      pageLimit: number;
      crawlDepth: number;
      viewports: ViewportOption[];
      repoFullName?: string;
      branch?: string;
    }): Promise<Scan | null> => {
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

  const regenerateInvestigation = useCallback(
    async (findingId: string) => {
      try {
        const finding = await backendApi.getFinding(findingId);
        setFindings((prev) => prev.map((item) => (item.id === findingId ? finding : item)));
        addToast({
          title: 'Investigation refreshed',
          description: 'Showing the latest investigation saved by the backend.',
          variant: 'info',
        });
      } catch (error) {
        addToast({
          title: 'Could not refresh investigation',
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
        const repair = await backendApi.createRepair({
          findingId: finding.id,
          mode,
          filePath: finding.aiHypothesis.filePath ?? finding.confirmedEvidence.sourceFile,
          promptText: finding.aiHypothesis.recommendedSolution,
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
    [addToast, repairs]
  );

  const toggleGitHubConnection = useCallback(
    (connected: boolean) => {
      setGithubConnected(false);
      addToast({
        title: connected ? 'GitHub integration unavailable' : 'GitHub disconnected',
        description: connected
          ? 'Repository authorization is not available from the backend yet.'
          : 'GitHub repository access is disconnected.',
        variant: connected ? 'warning' : 'info',
      });
    },
    [addToast]
  );

  const toggleRepoConnection = useCallback(
    (_repoId: string) => {
      addToast({
        title: 'Repository sync unavailable',
        description: 'The backend does not provide repository synchronization yet.',
        variant: 'warning',
      });
    },
    [addToast]
  );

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
        activities: [],
        toasts,
        githubConnected,
        githubAccountHandle: '',
        addToast,
        dismissToast,
        createScan,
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
