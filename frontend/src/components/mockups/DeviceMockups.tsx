import React from 'react';
import { cn } from '@/utils/format';

interface MockupProps {
  /** Optional screenshot image URL to drop in later. Leave undefined to keep screen completely blank. */
  screenshotSrc?: string;
  screenshotAlt?: string;
  objectFit?: 'contain' | 'cover';
  className?: string;
}

/**
 * Reusable realistic silver laptop mockup with an intentionally blank,
 * neutral light screen (#F8FAF9) ready for future real audit screenshots.
 */
export const LaptopMockup: React.FC<MockupProps> = ({
  screenshotSrc,
  screenshotAlt = 'BugHunter AI desktop audit preview',
  objectFit = 'cover',
  className,
}) => {
  return (
    <div className={cn('relative mx-auto w-full select-none', className)}>
      {/* Lid / Screen Frame */}
      <div
        className="relative mx-auto w-[92%] rounded-t-[20px] sm:rounded-t-[26px] border-[2px] border-[#D6DFDC] bg-gradient-to-b from-[#ECEFED] via-[#DFE5E3] to-[#CFD7D4] p-[10px] sm:p-[14px] shadow-[0_26px_64px_-16px_rgba(23,37,34,0.20),0_8px_20px_-6px_rgba(23,37,34,0.08)]"
        style={{
          transform: 'perspective(1800px) rotateX(2deg)',
          transformOrigin: 'bottom center',
        }}
      >
        {/* Inner dark ultra-thin bezel */}
        <div className="relative overflow-hidden rounded-[11px] sm:rounded-[14px] bg-[#1E2523] p-[4px] sm:p-[6px] ring-1 ring-black/10">
          {/* Subtle top webcam notch dot */}
          <div className="pointer-events-none absolute left-1/2 top-[3px] z-10 flex -translate-x-1/2 items-center justify-center">
            <span className="h-[4px] w-[4px] rounded-full bg-[#36423F] ring-1 ring-black/40" />
          </div>

          {/* Replaceable blank screen container */}
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[8px] sm:rounded-[10px] bg-[#F8FAF9]">
            {screenshotSrc ? (
              <img
                src={screenshotSrc}
                alt={screenshotAlt}
                className={cn(
                  'h-full w-full',
                  objectFit === 'contain' ? 'object-contain' : 'object-cover'
                )}
              />
            ) : (
              /* Intentionally completely blank neutral surface */
              <div className="h-full w-full bg-[#F8FAF9]" aria-label="Blank laptop screenshot placeholder" />
            )}
          </div>
        </div>
      </div>

      {/* Silver Laptop Base / Chassis */}
      <div className="relative mx-auto h-[14px] sm:h-[18px] w-full rounded-b-[14px] rounded-t-[3px] border border-[#CFD7D4] bg-gradient-to-b from-[#F5F7F6] via-[#E2E7E5] to-[#C6CFCC] shadow-[0_14px_28px_-10px_rgba(23,37,34,0.22)]">
        {/* Thumb indent */}
        <div className="mx-auto h-[4px] sm:h-[5px] w-[14%] rounded-b-md bg-[#C2CBC8] shadow-inner" />
      </div>
      {/* Soft ambient floor shadow */}
      <div className="mx-auto mt-1 h-3 w-[86%] rounded-full bg-[#172522]/10 blur-md" />
    </div>
  );
};

/**
 * Reusable modern smartphone mockup with an intentionally blank,
 * neutral light screen (#F8FAF9) ready for future real mobile screenshots.
 */
export const MobileMockup: React.FC<MockupProps> = ({
  screenshotSrc,
  screenshotAlt = 'BugHunter AI mobile audit preview',
  objectFit = 'cover',
  className,
}) => {
  return (
    <div className={cn('relative select-none', className)}>
      {/* Outer titanium/silver frame */}
      <div className="relative rounded-[28px] sm:rounded-[34px] border-[2px] border-[#CFD8D5] bg-gradient-to-b from-[#EDF1EF] via-[#DCE3E0] to-[#C7D0CD] p-[6px] sm:p-[8px] shadow-[0_24px_50px_-12px_rgba(23,37,34,0.24),0_6px_16px_-4px_rgba(23,37,34,0.10)]">
        {/* Inner thin dark bezel */}
        <div className="relative overflow-hidden rounded-[22px] sm:rounded-[27px] bg-[#1C2321] p-[4px] sm:p-[5px]">
          {/* Subtle top pill speaker/camera */}
          <div className="pointer-events-none absolute left-1/2 top-[9px] sm:top-[11px] z-10 h-[8px] sm:h-[10px] w-[38px] sm:w-[46px] -translate-x-1/2 rounded-full bg-[#111715]" />

          {/* Replaceable blank screen container */}
          <div className="relative aspect-[9/19.2] w-full overflow-hidden rounded-[18px] sm:rounded-[22px] bg-[#F8FAF9]">
            {screenshotSrc ? (
              <img
                src={screenshotSrc}
                alt={screenshotAlt}
                className={cn(
                  'h-full w-full',
                  objectFit === 'contain' ? 'object-contain' : 'object-cover'
                )}
              />
            ) : (
              /* Intentionally completely blank neutral surface */
              <div className="h-full w-full bg-[#F8FAF9]" aria-label="Blank mobile screenshot placeholder" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
