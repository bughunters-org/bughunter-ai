import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/utils/format';

export interface TimelineStep {
  stepNumber: string;
  title: string;
  description: string;
  icon: LucideIcon;
}

export const StepTimeline: React.FC<{ steps: TimelineStep[]; className?: string }> = ({
  steps,
  className,
}) => {
  return (
    <div className={cn('relative', className)}>
      {/* Desktop horizontal connecting line */}
      <div
        aria-hidden="true"
        className="hidden lg:block absolute left-[12%] right-[12%] top-7 h-[2px] bg-gradient-to-r from-[#DDF8F1] via-[#5ED6C1] to-[#DDF8F1]"
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4 lg:gap-7">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <div
              key={step.stepNumber}
              className="relative flex flex-row lg:flex-col items-start lg:items-center gap-4 lg:text-center"
            >
              {/* Mobile vertical connecting line */}
              {index < steps.length - 1 && (
                <div
                  aria-hidden="true"
                  className="lg:hidden absolute left-7 top-14 -bottom-6 w-[2px] bg-[#DDF8F1]"
                />
              )}
              <div className="relative z-10 flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#BCECE1] bg-white shadow-card">
                <Icon className="h-5 w-5 text-[#167F70]" />
                <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#5ED6C1] text-[11px] font-bold text-[#172522] ring-2 ring-white">
                  {step.stepNumber}
                </span>
              </div>
              <div className="lg:mt-2 rounded-2xl border border-[#E5EFEB] bg-white p-5 shadow-[0_2px_10px_rgba(23,37,34,0.03)] w-full">
                <h3 className="font-display text-base font-semibold text-[#172522]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#687A76]">
                  {step.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
