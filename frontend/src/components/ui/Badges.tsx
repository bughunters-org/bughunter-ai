import React from 'react';
import { Severity } from '@/types';
import { cn } from '@/utils/format';

const SEVERITY_MAP: Record<Severity, { label: string; classes: string; dot: string }> = {
  critical: {
    label: 'Critical',
    classes: 'bg-[#FDF0F1] text-[#B4323B] border-[#F6CED1]',
    dot: 'bg-[#E45C64]',
  },
  high: {
    label: 'High',
    classes: 'bg-[#FEF6EC] text-[#A46716] border-[#F8E0BF]',
    dot: 'bg-[#E5A545]',
  },
  medium: {
    label: 'Medium',
    classes: 'bg-[#F6FCFA] text-[#167F70] border-[#BCECE1]',
    dot: 'bg-[#5ED6C1]',
  },
  low: {
    label: 'Low',
    classes: 'bg-[#F4F7F6] text-[#687A76] border-[#E5EFEB]',
    dot: 'bg-[#8FA39E]',
  },
};

export const SeverityBadge: React.FC<{ severity: Severity; className?: string }> = ({
  severity,
  className,
}) => {
  const cfg = SEVERITY_MAP[severity];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        cfg.classes,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', cfg.dot)} />
      {cfg.label}
    </span>
  );
};

type GenericStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'pending'
  | 'tested'
  | 'skipped'
  | 'open'
  | 'investigating'
  | 'repair_ready'
  | 'verified'
  | 'dismissed'
  | 'suggested'
  | 'awaiting_approval'
  | 'applied_to_branch'
  | 'testing'
  | 'verification_failed'
  | 'rejected'
  | 'connected'
  | 'disconnected'
  | 'sync_needed'
  | 'Passed'
  | 'Failed'
  | 'Pending'
  | 'Not Run';

const STATUS_MAP: Record<string, { label: string; classes: string }> = {
  completed: { label: 'Completed', classes: 'bg-[#EDF9F4] text-[#167F70] border-[#BBE9D8]' },
  tested: { label: 'Tested', classes: 'bg-[#EDF9F4] text-[#167F70] border-[#BBE9D8]' },
  skipped: { label: 'Skipped', classes: 'bg-[#F4F7F6] text-[#687A76] border-[#E5EFEB]' },
  verified: { label: 'Verified', classes: 'bg-[#EDF9F4] text-[#167F70] border-[#BBE9D8]' },
  Passed: { label: 'Passed', classes: 'bg-[#EDF9F4] text-[#167F70] border-[#BBE9D8]' },
  connected: { label: 'Connected', classes: 'bg-[#EDF9F4] text-[#167F70] border-[#BBE9D8]' },
  running: { label: 'Running', classes: 'bg-[#DDF8F1] text-[#167F70] border-[#A7E9DC]' },
  testing: { label: 'Testing', classes: 'bg-[#DDF8F1] text-[#167F70] border-[#A7E9DC]' },
  queued: { label: 'Queued', classes: 'bg-[#F6FCFA] text-[#687A76] border-[#E5EFEB]' },
  pending: { label: 'Pending', classes: 'bg-[#F6FCFA] text-[#687A76] border-[#E5EFEB]' },
  Pending: { label: 'Pending', classes: 'bg-[#F6FCFA] text-[#687A76] border-[#E5EFEB]' },
  'Not Run': { label: 'Not Run', classes: 'bg-[#F4F7F6] text-[#687A76] border-[#E5EFEB]' },
  open: { label: 'Open', classes: 'bg-[#FEF6EC] text-[#A46716] border-[#F8E0BF]' },
  investigating: { label: 'Investigating', classes: 'bg-[#EDF8F6] text-[#167F70] border-[#BCECE1]' },
  repair_ready: { label: 'Repair Ready', classes: 'bg-[#DDF8F1] text-[#167F70] border-[#A7E9DC]' },
  suggested: { label: 'Suggested', classes: 'bg-[#F6FCFA] text-[#167F70] border-[#CBEFE6]' },
  awaiting_approval: { label: 'Awaiting Approval', classes: 'bg-[#FEF6EC] text-[#A46716] border-[#F8E0BF]' },
  applied_to_branch: { label: 'Applied to Branch', classes: 'bg-[#DDF8F1] text-[#167F70] border-[#A7E9DC]' },
  failed: { label: 'Failed', classes: 'bg-[#FDF0F1] text-[#B4323B] border-[#F6CED1]' },
  Failed: { label: 'Failed', classes: 'bg-[#FDF0F1] text-[#B4323B] border-[#F6CED1]' },
  verification_failed: { label: 'Verification Failed', classes: 'bg-[#FDF0F1] text-[#B4323B] border-[#F6CED1]' },
  rejected: { label: 'Rejected', classes: 'bg-[#FDF0F1] text-[#B4323B] border-[#F6CED1]' },
  dismissed: { label: 'Dismissed', classes: 'bg-[#F4F7F6] text-[#687A76] border-[#E5EFEB]' },
  disconnected: { label: 'Disconnected', classes: 'bg-[#F4F7F6] text-[#687A76] border-[#E5EFEB]' },
  sync_needed: { label: 'Sync Needed', classes: 'bg-[#FEF6EC] text-[#A46716] border-[#F8E0BF]' },
};

export const StatusBadge: React.FC<{ status: GenericStatus; className?: string }> = ({
  status,
  className,
}) => {
  const cfg = STATUS_MAP[status] ?? {
    label: String(status),
    classes: 'bg-[#F6FCFA] text-[#687A76] border-[#E5EFEB]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        cfg.classes,
        className
      )}
    >
      {cfg.label}
    </span>
  );
};
