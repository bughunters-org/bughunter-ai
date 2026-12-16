import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/utils/format';

interface FeatureCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  accent?: 'white' | 'mint';
  badge?: string;
  className?: string;
}

export const FeatureCard: React.FC<FeatureCardProps> = ({
  title,
  description,
  icon: Icon,
  accent = 'white',
  badge,
  className,
}) => {
  return (
    <div
      className={cn(
        'group rounded-[20px] border p-6 sm:p-7 transition-all duration-200',
        accent === 'mint'
          ? 'border-[#CBEFE6] bg-[#F6FCFA] hover:border-[#A7E9DC] hover:shadow-soft'
          : 'border-[#E5EFEB] bg-white hover:border-[#BCECE1] hover:shadow-card',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#DDF8F1] bg-[#EDFBF7] text-[#167F70] transition-transform duration-200 group-hover:scale-105">
          <Icon className="h-5 w-5 stroke-[1.9]" />
        </div>
        {badge && (
          <span className="rounded-full bg-[#DDF8F1] px-2.5 py-0.5 text-[11px] font-medium text-[#167F70]">
            {badge}
          </span>
        )}
      </div>
      <h3 className="mt-5 font-display text-lg font-semibold text-[#172522]">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-[#687A76]">{description}</p>
    </div>
  );
};

interface TestingModuleCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  selected: boolean;
  onToggle: () => void;
}

export const TestingModuleCard: React.FC<TestingModuleCardProps> = ({
  title,
  description,
  icon: Icon,
  selected,
  onToggle,
}) => {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={selected}
      className={cn(
        'flex w-full items-start gap-3.5 rounded-[18px] border p-4 text-left transition-all duration-150',
        selected
          ? 'border-[#5ED6C1] bg-[#F6FCFA] shadow-[0_4px_14px_rgba(94,214,193,0.12)]'
          : 'border-[#E5EFEB] bg-white hover:border-[#CBEFE6]'
      )}
    >
      <div
        className={cn(
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors',
          selected ? 'bg-[#5ED6C1] text-[#172522]' : 'bg-[#F6FCFA] text-[#687A76]'
        )}
      >
        <Icon className="h-5 w-5 stroke-[1.9]" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-sm text-[#172522]">{title}</span>
          <span
            className={cn(
              'flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors',
              selected ? 'bg-[#167F70]' : 'bg-[#DDE7E4]'
            )}
          >
            <span
              className={cn(
                'h-4 w-4 rounded-full bg-white shadow-sm transition-transform',
                selected ? 'translate-x-4' : 'translate-x-0'
              )}
            />
          </span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[#687A76]">{description}</p>
      </div>
    </button>
  );
};
