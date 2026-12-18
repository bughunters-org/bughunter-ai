import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  GitPullRequest,
  RotateCcw,
  CheckCircle2,
  Clock,
  Info,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { StatusBadge } from '@/components/ui/Badges';
import { CodeDiffViewer } from '@/components/app/CodeDiffViewer';
import { SecondaryButton } from '@/components/ui/Buttons';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';

export const RepairHistoryPage: React.FC = () => {
  const { repairs } = useApp();
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">
          Repair history.
        </h1>
        <p className="mt-1 text-sm text-[#687A76]">
          Track every proposed, approved and verified repair.
        </p>
      </div>

      <div className="overflow-hidden rounded-[18px] border border-[#E5EFEB] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E5EFEB] bg-[#F6FCFA] text-[11px] font-semibold uppercase tracking-wider text-[#687A76]">
                <th className="px-5 py-3.5">Repair ID</th>
                <th className="px-4 py-3.5">Finding</th>
                <th className="px-4 py-3.5">Repository</th>
                <th className="px-4 py-3.5">Branch</th>
                <th className="px-4 py-3.5">Date</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Verification Result</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EFEB] text-sm">
              {repairs.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => navigate(`/app/repairs/${r.id}`)}
                  className="cursor-pointer hover:bg-[#F6FCFA]/75"
                >
                  <td className="px-5 py-4 font-mono text-xs font-semibold text-[#172522]">
                    {r.id}
                  </td>
                  <td className="px-4 py-4 max-w-xs">
                    <p className="truncate font-medium text-[#172522]">{r.findingTitle}</p>
                    <p className="text-xs text-[#687A76]">
                      {r.findingId} · {r.mode === 'github' ? 'GitHub Repair' : 'Prompt Only'}
                    </p>
                  </td>
                  <td className="px-4 py-4 text-xs text-[#172522] whitespace-nowrap">
                    {r.repository}
                  </td>
                  <td className="px-4 py-4 font-mono text-xs text-[#687A76] whitespace-nowrap">
                    {r.repairBranch}
                  </td>
                  <td className="px-4 py-4 text-xs text-[#687A76] whitespace-nowrap">{r.date}</td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    <StatusBadge status={r.verificationResult} />
                  </td>
                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/app/repairs/${r.id}`);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5EFEB] bg-white px-3 py-1.5 text-xs font-medium text-[#172522] hover:border-[#5ED6C1]"
                    >
                      Details
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#167F70]" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const RepairDetailsPage: React.FC = () => {
  const { repairId } = useParams<{ repairId: string }>();
  const { repairs, updateRepairStatus, addToast } = useApp();
  const [revertOpen, setRevertOpen] = useState(false);

  const repair = repairs.find((r) => r.id === repairId) ?? repairs[0];
  if (!repair) return null;

  const isPromptOnly = repair.mode === 'prompt';

  const handleConfirmRevert = () => {
    setRevertOpen(false);
    updateRepairStatus(repair.id, 'rejected', 'Not Run', {
      timestamp: 'Just now',
      label: 'Repair reverted',
      detail: 'Developer reverted the proposed repair.',
      completed: true,
    });
    addToast({
      title: 'Repair reverted',
      description: 'The repair status has been updated in the backend.',
      variant: 'info',
    });
  };

  return (
    <div className="space-y-6">
      <Link
        to="/app/repairs"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#687A76] hover:text-[#172522]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Repair History
      </Link>

      <div className="flex flex-col justify-between gap-4 rounded-[20px] border border-[#E5EFEB] bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#167F70]">{repair.id}</span>
            <StatusBadge status={repair.status} />
            <StatusBadge status={repair.verificationResult} />
          </div>
          <h1 className="mt-2 font-display text-xl font-bold text-[#172522]">
            {repair.findingTitle}
          </h1>
          <p className="mt-1 text-xs text-[#687A76]">
            {repair.repository} · Branch: <span className="font-mono">{repair.repairBranch}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isPromptOnly && repair.prUrl && (
            <a href={repair.prUrl} target="_blank" rel="noreferrer">
              <SecondaryButton size="sm" pill={false}>
                <GitPullRequest className="h-3.5 w-3.5 text-[#167F70]" />
                PR Link
              </SecondaryButton>
            </a>
          )}
          {!isPromptOnly && (
            <SecondaryButton size="sm" pill={false} onClick={() => setRevertOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" />
              Restore / Revert via Safe PR
            </SecondaryButton>
          )}
        </div>
      </div>

      {/* For prompt-only repairs: show suggestion history without fake code rollback */}
      {isPromptOnly ? (
        <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-6 space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-[#CBEFE6] bg-[#F6FCFA] px-4 py-3 text-xs text-[#172522]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#167F70]" />
            <span>
              This was a <strong>Prompt-Only Repair</strong>. No repository branch was modified, so
              code rollback controls do not apply.
            </span>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#172522]">Suggested Prompt Summary</h2>
            <p className="mt-2 rounded-xl border border-[#E5EFEB] bg-[#FAFDFC] p-4 font-mono text-xs text-[#172522]">
              {repair.promptText}
            </p>
          </div>
        </div>
      ) : (
        repair.diffLines && (
          <CodeDiffViewer
            filePath={repair.filePath}
            lines={repair.diffLines}
            label="Recorded Patch Diff"
          />
        )
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Timeline */}
        <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-6">
          <h2 className="font-display text-base font-semibold text-[#172522]">Repair Timeline</h2>
          <div className="mt-4 space-y-4">
            {repair.timeline.map((step, idx) => (
              <div key={idx} className="flex items-start gap-3">
                {step.completed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#21A67A]" />
                ) : (
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#E5A545]" />
                )}
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#172522]">{step.label}</span>
                    <span className="text-xs text-[#687A76]">{step.timestamp}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#687A76]">{step.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Test Results */}
        <div className="rounded-[20px] border border-[#E5EFEB] bg-white p-6">
          <h2 className="font-display text-base font-semibold text-[#172522]">
            Verification Test Results
          </h2>
          {repair.testResults && repair.testResults.length > 0 ? (
            <div className="mt-4 space-y-3">
              {repair.testResults.map((t) => (
                <div
                  key={t.suite}
                  className="flex items-center justify-between rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-3.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#172522]">{t.suite}</p>
                    <p className="mt-0.5 text-[#687A76]">Duration: {t.duration}</p>
                  </div>
                  <span className="rounded-full bg-[#EDF9F4] border border-[#BBE9D8] px-2.5 py-0.5 font-semibold text-[#167F70]">
                    {t.passed} passed · {t.failed} failed
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-xs text-[#687A76]">
              Verification tests have not been executed for this repair yet.
            </p>
          )}
        </div>
      </div>

      <ConfirmationModal
        open={revertOpen}
        title="Create safe revert pull request?"
        description="BugHunter AI performs rollbacks using a safe new revert commit or pull request so later developer changes are never silently erased."
        confirmLabel="Stage Revert PR (Demo)"
        onConfirm={handleConfirmRevert}
        onCancel={() => setRevertOpen(false)}
      />
    </div>
  );
};
