import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'info' | 'success';
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-5 right-5 z-50 pointer-events-none max-w-sm w-[calc(100vw-2.5rem)] sm:w-auto"
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            role="status"
            className="pointer-events-auto flex items-center gap-3 rounded-xl glass-panel border border-[#00D4FF]/40 shadow-xl shadow-black/50 px-4 py-3 text-sm text-slate-100"
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#39FF14] shrink-0" aria-hidden="true" />
            ) : (
              <Info className="w-4 h-4 text-[#38E8FF] shrink-0" aria-hidden="true" />
            )}
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
