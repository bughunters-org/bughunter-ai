import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  GitPullRequest,
  ShieldCheck,
} from 'lucide-react';
import { ActivityEvent } from '@/types';

const EVENT_ICON: Record<ActivityEvent['type'], { icon: React.FC<{ className?: string }>; bg: string }> = {
  scan_completed: { icon: CheckCircle2, bg: 'bg-[#DDF8F1] text-[#167F70]' },
  finding_detected: { icon: AlertTriangle, bg: 'bg-[#FEF6EC] text-[#A46716]' },
  ai_investigation_completed: { icon: Sparkles, bg: 'bg-[#F6FCFA] text-[#167F70]' },
  repair_approved: { icon: GitPullRequest, bg: 'bg-[#EDF9F4] text-[#21A67A]' },
  verification_completed: { icon: ShieldCheck, bg: 'bg-[#DDF8F1] text-[#167F70]' },
};

export const ActivityTimeline: React.FC<{ events: ActivityEvent[] }> = ({ events }) => {
  return (
    <div className="space-y-4">
      {events.map((event, idx) => {
        const cfg = EVENT_ICON[event.type];
        const Icon = cfg.icon;
        return (
          <div key={event.id} className="relative flex gap-3.5">
            {idx < events.length - 1 && (
              <div
                aria-hidden="true"
                className="absolute left-[15px] top-8 -bottom-4 w-[1.5px] bg-[#E5EFEB]"
              />
            )}
            <div
              className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E5EFEB] ${cfg.bg}`}
            >
              <Icon className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-[#172522]">{event.title}</p>
                <span className="text-xs text-[#687A76]">{event.timestamp}</span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-[#687A76]">{event.description}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
};
