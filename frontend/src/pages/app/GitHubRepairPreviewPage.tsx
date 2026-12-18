import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  GitBranch,
  CheckCircle2,
  XCircle,
  Play,
  Maximize2,
  Monitor,
  Tablet,
  Smartphone,
  Info,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { StatusBadge } from '@/components/ui/Badges';
import { CodeDiffViewer } from '@/components/app/CodeDiffViewer';
import { ScreenshotPreview } from '@/components/app/ScreenshotPreview';
import { PrimaryButton, SecondaryButton, DestructiveButton } from '@/components/ui/Buttons';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { ViewportOption } from '@/types';
import { cn } from '@/utils/format';

export const GitHubRepairPreviewPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { repairs, updateRepairStatus, addToast } = useApp();

  const githubRepairs = repairs.filter((r) => r.mode === 'github');
  const requestedId = searchParams.get('repairId');
  const repair =
    githubRepairs.find((r) => r.id === requestedId) ?? githubRepairs[0] ?? repairs[0];

  const [viewport, setViewport] = useState<ViewportOption>('desktop');
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [fullDiffModal, setFullDiffModal] = useState(false);

  if (!repair) return null;

  const handleConfirmApprove = () => {
    setApproveModalOpen(false);
    updateRepairStatus(repair.id, 'applied_to_branch', 'Pending', {
      timestamp: 'Just now',
      label: 'Developer approved proposed repair',
      detail: `Creating branch ${repair.repairBranch} and opening Pull Request on GitHub`,
      completed: true,
    });
    addToast({
      title: `Repair ${repair.id} approved`,
      description: 'Creating branch and Pull Request via GitHub API.',
      variant: 'success',
    });
  };

  const handleConfirmReject = () => {
    setRejectModalOpen(false);
    updateRepairStatus(repair.id, 'rejected', 'Not Run', {
      timestamp: 'Just now',
      label: 'Repair rejected',
      detail: 'Developer declined the proposed code change.',
      completed: true,
    });
    addToast({
      title: `Repair ${repair.id} rejected`,
      variant: 'warning',
    });
  };

  const handleRunVerification = () => {
    updateRepairStatus(repair.id, 'verified', undefined, {
      timestamp: 'Just now',
      label: 'Verification check triggered',
      detail: 'Running live verification check against target URL.',
      completed: true,
    });
    addToast({
      title: 'Verification started',
      description: 'Live verification result will be recorded in repair history.',
      variant: 'info',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            to="/app/repairs"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#687A76] hover:text-[#172522]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Repair History
          </Link>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">
            Review your proposed repair.
          </h1>
          <p className="mt-1 text-sm text-[#687A76]">
            Inspect code diffs, review branch targets, and explicitly approve or reject before
            creating a pull request.
          </p>
        </div>

        <Link to={`/app/repairs/${repair.id}`}>
          <SecondaryButton size="sm" pill={false}>
            View Repair Record
          </SecondaryButton>
        </Link>
      </div>

      {/* Transparency Banner */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#CBEFE6] bg-[#F6FCFA] px-4 py-3 text-xs text-[#172522]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#167F70]" />
        <span>
          <strong>Developer Approval Gate:</strong> Approving this repair creates the branch,
          commits the AI-generated patch, and opens a Pull Request on your connected GitHub
          repository.
        </span>
      </div>

      {/* Metadata Summary */}
      <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-5 sm:p-6">
        <div className="grid grid-cols-1 items-start gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <span className="text-[#687A76]">Repair ID &amp; Status</span>
            <div className="mt-1 flex items-center gap-2">
              <span className="font-mono font-semibold text-[#172522]">{repair.id}</span>
              <StatusBadge status={repair.status} />
            </div>
          </div>
          <div>
            <span className="text-[#687A76]">Repository</span>
            <p className="mt-1 font-mono font-semibold text-[#172522]">{repair.repository || 'repository name not loaded'}</p>
          </div>
          <div>
            <span className="text-[#687A76]">Related Finding</span>
            <p className="mt-1 font-medium text-[#172522]">
              <Link to={`/app/findings/${repair.findingId}`} className="text-[#167F70] hover:underline">
                {repair.findingId}
              </Link>{' '}
              · {repair.findingTitle}
            </p>
          </div>
          <div className="min-w-0">
            <span className="block text-[#687A76]">Original Branch</span>
            <div className="mt-1 flex min-w-0 items-center gap-1.5 font-mono font-semibold text-[#172522]">
              <GitBranch className="h-3.5 w-3.5 shrink-0 text-[#687A76]" />
              <span className="truncate">{repair.originalBranch || 'main'}</span>
            </div>
          </div>
          <div className="min-w-0 sm:col-span-2">
            <span className="block text-[#687A76]">Proposed Repair Branch</span>
            <div className="mt-1 flex min-w-0 items-center gap-1.5 font-mono font-semibold text-[#167F70]">
              <GitBranch className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{repair.repairBranch || 'main'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Code Diff Viewer */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#172522]">Code Diff Viewer</h2>
          <SecondaryButton
            type="button"
            size="sm"
            pill={false}
            onClick={() => setFullDiffModal(true)}
          >
            <Maximize2 className="h-3.5 w-3.5" />
            View Full Diff
          </SecondaryButton>
        </div>

        <CodeDiffViewer
          filePath={repair.filePath ?? 'src/components/checkout/CheckoutForm.tsx'}
          lines={repair.diffLines ?? []}
          label="Proposed Patch"
        />
      </div>

      {/* Website Preview — Blank Replaceable Containers */}
      <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#172522]">
              Website Preview (Before / After)
            </h2>
            <p className="text-xs text-[#687A76]">
              Blank replaceable containers — rendered screenshots appear only after live captures
              are available.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-1">
            {(
              [
                { id: 'desktop', label: 'Desktop', icon: Monitor },
                { id: 'tablet', label: 'Tablet', icon: Tablet },
                { id: 'mobile', label: 'Mobile', icon: Smartphone },
              ] as const
            ).map((vp) => {
              const Icon = vp.icon;
              return (
                <button
                  key={vp.id}
                  type="button"
                  onClick={() => setViewport(vp.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                    viewport === vp.id
                      ? 'bg-white text-[#172522] shadow-sm'
                      : 'text-[#687A76] hover:text-[#172522]'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {vp.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ScreenshotPreview
            title="Original website preview"
            viewport={viewport}
            placeholderNote="Original audit screenshot container (blank until live capture is attached)."
          />
          <ScreenshotPreview
            title="Proposed repaired website preview"
            viewport={viewport}
            placeholderNote="Repaired preview renders here only after the patch is applied and verified in an isolated environment."
          />
        </div>
      </div>

      {/* Approval Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#E5EFEB] bg-white p-5">
        <div className="text-xs text-[#687A76]">
          Review completed? Approve to stage on <code className="font-mono text-[#172522]">{repair.repairBranch}</code>.
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <DestructiveButton
            type="button"
            size="md"
            onClick={() => setRejectModalOpen(true)}
          >
            <XCircle className="h-4 w-4" />
            Reject Repair
          </DestructiveButton>
          <SecondaryButton
            type="button"
            size="md"
            pill={false}
            onClick={handleRunVerification}
          >
            <Play className="h-4 w-4 text-[#167F70]" />
            Run Verification
          </SecondaryButton>
          <PrimaryButton
            type="button"
            size="md"
            pill={false}
            onClick={() => setApproveModalOpen(true)}
          >
            <CheckCircle2 className="h-4 w-4" />
            Approve Repair
          </PrimaryButton>
        </div>
      </div>

      {/* Approval Confirmation Dialog */}
      <ConfirmationModal
        open={approveModalOpen}
        title="Approve proposed repair?"
        description="Approving stages this patch on an isolated repair branch. It will never push directly to your production branch."
        confirmLabel="Confirm Approval (Demo)"
        details={[
          `Repository: ${repair.repository}`,
          `Target repair branch: ${repair.repairBranch}`,
          `Modified file: ${repair.filePath ?? 'N/A'}`,
        ]}
        onConfirm={handleConfirmApprove}
        onCancel={() => setApproveModalOpen(false)}
      />

      <ConfirmationModal
        open={rejectModalOpen}
        title="Reject proposed repair?"
        description="This marks the repair suggestion as rejected in your audit history. No code changes will be applied."
        confirmLabel="Reject Repair"
        variant="destructive"
        onConfirm={handleConfirmReject}
        onCancel={() => setRejectModalOpen(false)}
      />

      {/* Full Diff Modal */}
      {fullDiffModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172522]/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl rounded-[22px] border border-[#E5EFEB] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#172522]">
                Full Diff — {repair.filePath}
              </h3>
              <SecondaryButton size="sm" pill={false} onClick={() => setFullDiffModal(false)}>
                Close
              </SecondaryButton>
            </div>
            <CodeDiffViewer
              filePath={repair.filePath}
              lines={repair.diffLines ?? []}
              label={repair.repairBranch}
            />
          </div>
        </div>
      )}
    </div>
  );
};
