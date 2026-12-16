import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/utils/format';

interface DashboardCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  badge?: string;
  className?: string;
}

export const DashboardCard: React.FC<DashboardCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  badge,
  className,
}) => {
  return (
    <div
      className={cn(
        'rounded-[18px] border border-[#E5EFEB] bg-white p-5 shadow-[0_1px_2px_rgba(23,37,34,0.03)] transition-shadow hover:shadow-card',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-[#687A76]">
          {title}
        </span>
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6FCFA] text-[#167F70] border border-[#E5EFEB]">
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-3 flex items-baseline gap-2.5">
        <span className="font-display text-2xl sm:text-3xl font-bold text-[#172522]">
          {value}
        </span>
        {badge && (
          <span className="rounded-full bg-[#DDF8F1] px-2 py-0.5 text-[11px] font-medium text-[#167F70]">
            {badge}
          </span>
        )}
      </div>
      {subtitle && <p className="mt-1.5 text-xs text-[#687A76]">{subtitle}</p>}
    </div>
  );
};
