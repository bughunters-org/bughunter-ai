import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/utils/format';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  action,
  className,
}) => {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[20px] border border-dashed border-[#CBEFE6] bg-[#F6FCFA]/60 px-6 py-12 text-center',
        className
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#DDF8F1] bg-white text-[#167F70] shadow-sm">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-4 font-display text-base font-semibold text-[#172522]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#687A76]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
};
