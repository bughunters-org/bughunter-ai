import React from 'react';
import { BrandLogo } from '@/components/ui/BrandLogo';

export const AuthLoadingScreen: React.FC<{ message?: string }> = ({
  message = 'Verifying your session...',
}) => {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center bg-[#F6FCFA] px-4 text-center"
      role="status"
      aria-live="polite"
    >
      <BrandLogo size="lg" />
      <div className="mt-6 flex items-center gap-3 rounded-full border border-[#E5EFEB] bg-white px-5 py-2.5 shadow-sm">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#DDF8F1] border-t-[#167F70]" />
        <span className="text-xs font-medium text-[#172522]">{message}</span>
      </div>
    </div>
  );
};
