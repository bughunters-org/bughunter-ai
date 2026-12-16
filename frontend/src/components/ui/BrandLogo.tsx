import React from 'react';
import { Shield, Bug } from 'lucide-react';
import { cn } from '@/utils/format';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className,
  size = 'md',
  showTagline = false,
}) => {
  const iconBox =
    size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-11 w-11 rounded-xl' : 'h-9 w-9 rounded-xl';
  const textSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-[17px]';

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <div
        className={cn(
          'relative flex items-center justify-center bg-gradient-to-br from-[#5ED6C1] to-[#167F70] text-white shadow-sm',
          iconBox
        )}
      >
        <Shield className="h-[58%] w-[58%] stroke-[2.2]" />
        <Bug className="absolute h-[32%] w-[32%] stroke-[2.4] text-[#DDF8F1]" />
      </div>
      <div className="flex flex-col leading-none">
        <span className={cn('font-display font-bold tracking-tight text-[#172522]', textSize)}>
          BugHunter <span className="text-[#167F70]">AI</span>
        </span>
        {showTagline && (
          <span className="mt-0.5 text-[11px] font-medium tracking-wide text-[#687A76]">
            Detect. Investigate. Repair. Verify.
          </span>
        )}
      </div>
    </div>
  );
};
