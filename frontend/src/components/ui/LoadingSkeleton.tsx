import React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/utils/format';

export const LoadingSkeleton: React.FC<{ className?: string }> = ({ className }) => {
  return (
    <div
      className={cn(
        'animate-pulse rounded-xl bg-gradient-to-r from-[#EEF6F4] via-[#F6FCFA] to-[#EEF6F4]',
        className
      )}
    />
  );
};

interface FilterDropdownProps {
  label: string;
  value: string;
  options: { label: string; value: string }[];
  onChange: (value: string) => void;
  className?: string;
}

export const FilterDropdown: React.FC<FilterDropdownProps> = ({
  label,
  value,
  options,
  onChange,
  className,
}) => {
  return (
    <div className={cn('relative inline-flex items-center', className)}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full appearance-none rounded-xl border border-[#E5EFEB] bg-white pl-3 pr-8 text-xs font-medium text-[#172522] transition-colors hover:border-[#A7E9DC] focus:border-[#5ED6C1] focus:outline-none"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {label}: {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#687A76]" />
    </div>
  );
};
