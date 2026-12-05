import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Loader2, Shield } from 'lucide-react';
import { CHANNEL_LABELS, type ChannelType } from '../shared/types.ts';

interface ScanningOverlayProps {
  channel: ChannelType;
  hasUrl: boolean;
}

export function ScanningOverlay({ channel, hasUrl }: ScanningOverlayProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  const steps = [
    `Preparing ${CHANNEL_LABELS[channel].toLowerCase()} screening`,
    'Checking high-risk wording and pressure tactics',
    ...(hasUrl ? ['Inspecting visible web link text (without opening links)'] : []),
    'Running AI contextual review & evaluating requested actions',
    'Validating evidence-based safety summary',
  ];

  useEffect(() => {
    setActiveIndex(0);
    const interval = window.setInterval(() => {
      setActiveIndex((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
    }, 950);
    return () => window.clearInterval(interval);
  }, [steps.length]);

  const progressPercent = Math.min(92, Math.round(((activeIndex + 1) / steps.length) * 90));

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      aria-live="polite"
      aria-busy="true"
      aria-label="Analyzing suspicious content"
      className="relative overflow-hidden rounded-2xl glass-panel border border-[#00D4FF]/35 p-6 sm:p-8 shadow-2xl shadow-black/50"
    >
      {/* Subtle scanning progress sweep line */}
      <motion.div
        aria-hidden="true"
        animate={{ x: ['-100%', '200%'] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute top-0 left-0 h-[2px] w-1/2 bg-gradient-to-r from-[#00D4FF] via-[#39FF14] to-transparent"
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[#00D4FF]/20">
        <div className="flex items-center gap-3.5">
          <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-gradient-to-br from-[#00D4FF]/15 to-[#39FF14]/15 border border-[#00D4FF]/40 text-[#39FF14] shrink-0">
            <Shield className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg sm:text-xl font-semibold text-white">
              Reviewing your submission
            </h2>
            <p className="text-sm text-slate-300">
              Evaluating evidence in real time — pause before replying or acting.
            </p>
          </div>
        </div>
        <span className="font-mono-tabular text-xs font-medium text-[#38E8FF] whitespace-nowrap shrink-0">
          Processing request
        </span>
      </div>

      {/* Progress bar tied to live in-flight state */}
      <div className="mt-5">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
          aria-label="Safety check progress"
          className="h-1.5 w-full rounded-full bg-[#081226] overflow-hidden"
        >
          <motion.div
            initial={{ width: '15%' }}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="h-full rounded-full bg-gradient-to-r from-[#00D4FF] to-[#39FF14]"
          />
        </div>
      </div>

      <ul className="mt-5 space-y-2.5">
        {steps.map((label, idx) => {
          const isCompleted = idx < activeIndex;
          const isCurrent = idx === activeIndex;
          return (
            <li
              key={label}
              className={`flex items-center gap-3 text-sm transition-colors ${
                isCompleted
                  ? 'text-[#5BFF7F]'
                  : isCurrent
                    ? 'text-white font-medium'
                    : 'text-slate-500'
              }`}
            >
              <span className="w-5 h-5 inline-flex items-center justify-center shrink-0">
                {isCompleted ? (
                  <Check className="w-4 h-4 text-[#39FF14]" aria-hidden="true" />
                ) : isCurrent ? (
                  <Loader2 className="w-4 h-4 text-[#38E8FF] animate-spin" aria-hidden="true" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-700" aria-hidden="true" />
                )}
              </span>
              <span>{label}</span>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}
