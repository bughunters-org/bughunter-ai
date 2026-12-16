import React from 'react';
import { Monitor, Tablet, Smartphone, ImageOff } from 'lucide-react';
import { ViewportOption } from '@/types';
import { cn } from '@/utils/format';

interface ScreenshotPreviewProps {
  title: string;
  src?: string;
  placeholderNote?: string;
  viewport?: ViewportOption;
  className?: string;
}

const VIEWPORT_ICON: Record<ViewportOption, React.FC<{ className?: string }>> = {
  desktop: Monitor,
  tablet: Tablet,
  mobile: Smartphone,
};

/**
 * Reusable replaceable screenshot container for the application workspace.
 * Displays an actual screenshot when `src` is provided, or a clean neutral
 * placeholder stating that no captured screenshot is currently attached.
 */
export const ScreenshotPreview: React.FC<ScreenshotPreviewProps> = ({
  title,
  src,
  placeholderNote = 'No live capture attached yet. Replaceable container for real audit screenshots.',
  viewport = 'desktop',
  className,
}) => {
  const Icon = VIEWPORT_ICON[viewport];

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[16px] border border-[#E5EFEB] bg-white',
        className
      )}
    >
      <div className="flex items-center justify-between border-b border-[#E5EFEB] bg-[#F6FCFA] px-4 py-2.5">
        <span className="text-xs font-medium text-[#172522]">{title}</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5EFEB] bg-white px-2.5 py-0.5 text-[11px] font-medium capitalize text-[#687A76]">
          <Icon className="h-3 w-3" />
          {viewport}
        </span>
      </div>

      <div className="flex aspect-[16/10] w-full items-center justify-center bg-[#F8FAF9] p-4">
        {src ? (
          <img src={src} alt={title} className="h-full w-full object-contain rounded-lg" />
        ) : (
          <div className="flex max-w-xs flex-col items-center text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#E5EFEB] bg-white text-[#687A76]">
              <ImageOff className="h-5 w-5" />
            </div>
            <p className="mt-3 text-xs font-medium text-[#172522]">Blank Preview Container</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#687A76]">{placeholderNote}</p>
          </div>
        )}
      </div>
    </div>
  );
};
