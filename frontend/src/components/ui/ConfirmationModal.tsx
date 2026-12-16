import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, AlertTriangle } from 'lucide-react';
import { PrimaryButton, SecondaryButton, DestructiveButton } from '@/components/ui/Buttons';

interface ConfirmationModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'destructive';
  details?: string[];
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  details,
  onConfirm,
  onCancel,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onCancel}
            className="fixed inset-0 bg-[#172522]/35 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 w-full max-w-md rounded-[22px] border border-[#E5EFEB] bg-white p-6 shadow-2xl"
          >
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close dialog"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-[#687A76] hover:bg-[#F6FCFA] hover:text-[#172522]"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  variant === 'destructive'
                    ? 'bg-[#FDF0F1] text-[#E45C64]'
                    : 'bg-[#DDF8F1] text-[#167F70]'
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 id="modal-title" className="font-display text-lg font-semibold text-[#172522]">
                  {title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#687A76]">{description}</p>
              </div>
            </div>

            {details && details.length > 0 && (
              <ul className="mt-4 space-y-1.5 rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-3.5 text-xs text-[#172522]">
                {details.map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#167F70]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
              <SecondaryButton type="button" size="sm" pill={false} onClick={onCancel}>
                {cancelLabel}
              </SecondaryButton>
              {variant === 'destructive' ? (
                <DestructiveButton type="button" size="sm" onClick={onConfirm}>
                  {confirmLabel}
                </DestructiveButton>
              ) : (
                <PrimaryButton type="button" size="sm" pill={false} onClick={onConfirm}>
                  {confirmLabel}
                </PrimaryButton>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
