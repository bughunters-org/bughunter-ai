import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { ToastMessage } from '@/types';

const TOAST_STYLE: Record<ToastMessage['variant'], { icon: React.FC<{ className?: string }>; border: string; iconColor: string }> = {
  success: { icon: CheckCircle2, border: 'border-[#BBE9D8]', iconColor: 'text-[#21A67A]' },
  info: { icon: Info, border: 'border-[#A7E9DC]', iconColor: 'text-[#167F70]' },
  warning: { icon: AlertTriangle, border: 'border-[#F8E0BF]', iconColor: 'text-[#E5A545]' },
  error: { icon: XCircle, border: 'border-[#F6CED1]', iconColor: 'text-[#E45C64]' },
};

export const ToastNotification: React.FC = () => {
  const { toasts, dismissToast } = useApp();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const cfg = TOAST_STYLE[toast.variant];
          const Icon = cfg.icon;
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border bg-white p-3.5 shadow-lg ${cfg.border}`}
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${cfg.iconColor}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[#172522]">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-xs text-[#687A76]">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="rounded-lg p-1 text-[#687A76] hover:bg-[#F6FCFA] hover:text-[#172522]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
