import React from 'react';
import {
  CheckCircle2,
  CircleDot,
  Clock,
  AlertCircle,
  PanelsTopLeft,
} from 'lucide-react';
import { ScanModuleProgress, TestingCategory } from '@/types';
import { StatusBadge } from '@/components/ui/Badges';
import { cn } from '@/utils/format';

const MODULE_ICONS: Record<TestingCategory, React.FC<{ className?: string }>> = {
  ui_visual: PanelsTopLeft,
};

export const ScanProgressCard: React.FC<{ module: ScanModuleProgress }> = ({ module }) => {
  const Icon = MODULE_ICONS[module.category];

  const statusIcon = () => {
    if (module.status === 'completed') return <CheckCircle2 className="h-4 w-4 text-[#21A67A]" />;
    if (module.status === 'running')
      return <CircleDot className="h-4 w-4 animate-pulse text-[#167F70]" />;
    if (module.status === 'failed') return <AlertCircle className="h-4 w-4 text-[#E45C64]" />;
    return <Clock className="h-4 w-4 text-[#687A76]" />;
  };

  return (
    <div
      className={cn(
        'rounded-[18px] border p-4 transition-all',
        !module.enabled
          ? 'border-[#E5EFEB] bg-[#F4F7F6] opacity-60'
          : module.status === 'running'
          ? 'border-[#5ED6C1] bg-[#F6FCFA]'
          : module.status === 'failed'
            ? 'border-[#F6CED1] bg-[#FDF9F9]'
            : 'border-[#E5EFEB] bg-white'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EDFBF7] text-[#167F70]">
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-[#172522]">{module.label}</h4>
            <p className="text-xs text-[#687A76]">{module.summary}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {module.enabled ? (
            <>
              {statusIcon()}
              <StatusBadge status={module.status} />
            </>
          ) : (
            <span className="rounded-full border border-[#E5EFEB] bg-white px-2 py-0.5 text-[10px] font-medium text-[#687A76]">
              Not running
            </span>
          )}
        </div>
      </div>

      <div className="mt-3.5">
        <div className="flex items-center justify-between text-[11px] font-medium text-[#687A76] mb-1">
          <span>Module progress</span>
          <span>{module.progress}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5EFEB]">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-500',
              module.status === 'failed' ? 'bg-[#E45C64]' : 'bg-[#5ED6C1]'
            )}
            style={{ width: `${module.progress}%` }}
          />
        </div>
      </div>
    </div>
  );
};
