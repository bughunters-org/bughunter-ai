import React, { useEffect, useState } from 'react';
import { Github, GitBranch, ShieldCheck, Info, Link2Off, Plus, Trash2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { PrimaryButton, SecondaryButton, DestructiveButton } from '@/components/ui/Buttons';
import { StatusBadge } from '@/components/ui/Badges';
import { EmptyState } from '@/components/ui/EmptyState';

export const GitHubIntegrationPage: React.FC = () => {
  const {
    repositories,
    githubConnected,
    githubAccountHandle,
    connectRepository,
    deleteRepository,
    toggleGitHubConnection,
    addToast,
  } = useApp();

  const [selectedRepoId, setSelectedRepoId] = useState(repositories[0]?.id ?? '');
  const activeRepo = repositories.find((r) => r.id === selectedRepoId) ?? repositories[0];
  const [selectedBranch, setSelectedBranch] = useState(activeRepo?.defaultBranch ?? 'main');
  const [repoInput, setRepoInput] = useState('');
  const [branchInput, setBranchInput] = useState('main');
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    if (activeRepo) {
      setSelectedRepoId(activeRepo.id);
      setSelectedBranch(activeRepo.defaultBranch);
    }
  }, [activeRepo]);

  const handleConnectRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = repoInput
      .trim()
      .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '');
    const parts = cleaned.split('/').filter(Boolean);
    if (parts.length < 2) {
      addToast({
        title: 'Invalid repository format',
        description: 'Enter owner/repository (for example: octocat/hello-world).',
        variant: 'error',
      });
      return;
    }
    setConnecting(true);
    const created = await connectRepository({
      owner: parts[0],
      repoName: parts[1],
      defaultBranch: branchInput.trim() || 'main',
    });
    setConnecting(false);
    if (created) {
      setRepoInput('');
      setBranchInput('main');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">
          Connect your GitHub repository.
        </h1>
        <p className="mt-1 text-sm text-[#687A76]">
          Link repositories to map findings to source files and review proposed branch repairs.
        </p>
      </div>

      {/* Explicit honesty & separation notice */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#CBEFE6] bg-[#F6FCFA] px-4 py-3 text-xs text-[#172522]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#167F70]" />
        <span>
          <strong>Separate from GitHub Login:</strong> Signing into BugHunter AI with GitHub OAuth
          verifies your identity only and never grants repository repair permissions. Repository
          access is requested separately below when a GitHub App backend is connected.
        </span>
      </div>

      {/* GitHub Integration Card */}
      <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-6 space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center border-b border-[#E5EFEB] pb-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6FCFA] border border-[#E5EFEB] text-[#172522]">
              <Github className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-semibold text-[#172522]">
                  GitHub App Connection
                </h2>
                <StatusBadge status={githubConnected ? 'connected' : 'disconnected'} />
              </div>
              <p className="text-xs text-[#687A76]">
                {githubConnected
                  ? `Preview account: ${githubAccountHandle}`
                  : 'No GitHub OAuth session active'}
              </p>
            </div>
          </div>

          {githubConnected ? (
            <DestructiveButton
              type="button"
              size="sm"
              onClick={() => toggleGitHubConnection(false)}
            >
              <Link2Off className="h-3.5 w-3.5" />
              Disconnect
            </DestructiveButton>
          ) : null}
        </div>

        <form onSubmit={handleConnectRepo} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label className="block text-xs font-medium text-[#172522]">
              Connect Repository (owner/repo or GitHub URL)
            </label>
            <input
              type="text"
              value={repoInput}
              onChange={(e) => setRepoInput(e.target.value)}
              placeholder="e.g., vercel/next.js"
              className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] px-3 text-sm focus:border-[#5ED6C1] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-[#172522]">Default Branch</label>
            <input
              type="text"
              value={branchInput}
              onChange={(e) => setBranchInput(e.target.value)}
              placeholder="main"
              className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] px-3 text-sm focus:border-[#5ED6C1] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3 flex items-end">
            <PrimaryButton
              type="submit"
              size="md"
              pill={false}
              loading={connecting}
              className="w-full justify-center"
            >
              <Plus className="h-4 w-4" />
              Connect Repo
            </PrimaryButton>
          </div>
        </form>

        {/* Selector & Permissions */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#172522]">
                Repository Selector
              </label>
              <select
                disabled={!githubConnected}
                value={selectedRepoId}
                onChange={(e) => {
                  const next = repositories.find((r) => r.id === e.target.value);
                  setSelectedRepoId(e.target.value);
                  if (next) setSelectedBranch(next.defaultBranch);
                }}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] bg-white px-3 text-sm disabled:bg-[#F4F7F6] disabled:text-[#687A76]"
              >
                {repositories.map((repo) => (
                  <option key={repo.id} value={repo.id}>
                    {repo.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#172522]">Branch Selector</label>
              <select
                disabled={!githubConnected}
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-[#E5EFEB] bg-white px-3 text-sm disabled:bg-[#F4F7F6] disabled:text-[#687A76]"
              >
                {(activeRepo?.branches ?? ['main']).map((branch) => (
                  <option key={branch} value={branch}>
                    {branch}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5EFEB] bg-[#F6FCFA] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#172522]">
              <ShieldCheck className="h-4 w-4 text-[#167F70]" />
              Requested Repository Permissions
            </div>
            <ul className="space-y-1.5 text-xs text-[#687A76]">
              <li>• Read source files for AI root-cause investigation</li>
              <li>• Create isolated <code className="font-mono text-[#172522]">bughunter/*</code> repair branches</li>
              <li>• Open pull requests after explicit developer approval</li>
              <li>• Never pushes directly to protected default branches</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Repository Cards */}
      <div>
        <h2 className="mb-3 font-display text-base font-semibold text-[#172522]">
        Available Repositories
        </h2>
        {repositories.length === 0 ? (
        <EmptyState
          icon={Github}
          title="No repositories available"
          description="The backend does not currently provide GitHub repository integration."
        />
        ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {repositories.map((repo) => (
            <div
              key={repo.id}
              className="rounded-[18px] border border-[#E5EFEB] bg-white p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Github className="h-4 w-4 text-[#172522]" />
                    <h3 className="font-mono text-sm font-semibold text-[#172522]">
                      {repo.fullName}
                    </h3>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#687A76]">
                    <span className="inline-flex items-center gap-1">
                      <GitBranch className="h-3.5 w-3.5" />
                      Default: <strong className="text-[#172522]">{repo.defaultBranch}</strong>
                    </span>
                    <span>Last preview sync: {repo.lastConnected}</span>
                  </div>
                </div>
                <StatusBadge status={githubConnected ? repo.status : 'disconnected'} />
              </div>

              <div className="flex items-center justify-between border-t border-[#E5EFEB] pt-3">
                <span className="text-[11px] text-[#687A76]">
                  {repo.branches.length} branches indexed
                </span>
                <SecondaryButton
                  type="button"
                  size="sm"
                  pill={false}
                  onClick={() => void deleteRepository(repo.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </SecondaryButton>
              </div>
            </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
