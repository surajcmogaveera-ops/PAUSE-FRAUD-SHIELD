import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Eye,
  Info,
  Link2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { RiskLevel, ScamAnalysisResult } from '../shared/types.ts';

interface AnalysisResultViewProps {
  result: ScamAnalysisResult;
  resultHeadingRef: React.RefObject<HTMLHeadingElement | null>;
  onCheckAnother: () => void;
  onCopySuccess: () => void;
}

const RISK_STYLES: Record<
  RiskLevel,
  {
    label: string;
    containerClass: string;
    iconBoxClass: string;
    badgeTextClass: string;
    Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }
> = {
  HIGH: {
    label: 'HIGH RISK',
    containerClass: 'bg-[#FF2A5F]/10 border-[#FF2A5F]/60',
    iconBoxClass: 'bg-[#FF2A5F]/18 border-[#FF2A5F]/55',
    badgeTextClass: 'text-[#FF5C8A]',
    Icon: ShieldAlert,
  },
  NEEDS_CAUTION: {
    label: 'NEEDS CAUTION',
    containerClass: 'bg-amber-950/35 border-amber-400/50',
    iconBoxClass: 'bg-amber-500/15 border-amber-400/40',
    badgeTextClass: 'text-amber-200',
    Icon: AlertTriangle,
  },
  NO_OBVIOUS_WARNING_SIGNS: {
    label: 'NO OBVIOUS WARNING SIGNS',
    containerClass: 'bg-[#39FF14]/8 border-[#39FF14]/55',
    iconBoxClass: 'bg-[#39FF14]/15 border-[#39FF14]/50',
    badgeTextClass: 'text-[#5BFF7F]',
    Icon: ShieldCheck,
  },
};

const CONFIDENCE_LABELS = {
  HIGH: 'High confidence',
  MEDIUM: 'Medium confidence',
  LOW: 'Low confidence',
} as const;

const SOURCE_LABELS = {
  ai: 'AI contextual review',
  safety_check: 'Automated safety rule',
  both: 'AI & automated rule',
} as const;

function buildPlainTextEvidenceSummary(result: ScamAnalysisResult): string {
  const lines = [
    `PAUSE Safety Check Result: ${RISK_STYLES[result.risk_level].label}`,
    `Summary: ${result.summary}`,
    `Confidence: ${CONFIDENCE_LABELS[result.confidence]}`,
    '',
    'Safe Next Steps:',
    ...result.recommended_actions.map((item, i) => `${i + 1}. ${item}`),
    '',
    'What to Avoid:',
    ...result.avoid_actions.map((item) => `- ${item}`),
  ];

  if (result.detected_patterns.length > 0) {
    lines.push('', 'Observed Evidence & Warning Signs:');
    for (const pattern of result.detected_patterns) {
      lines.push(`- ${pattern.pattern}: "${pattern.evidence}" — ${pattern.explanation}`);
    }
  }

  lines.push('', `Important Note: ${result.safety_notice}`);
  return lines.join('\n');
}

export function AnalysisResultView({
  result,
  resultHeadingRef,
  onCheckAnother,
  onCopySuccess,
}: AnalysisResultViewProps) {
  const style = RISK_STYLES[result.risk_level];
  const RiskIcon = style.Icon;

  const [expandedIndices, setExpandedIndices] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {};
    result.detected_patterns.forEach((_, idx) => {
      initial[idx] = true;
    });
    return initial;
  });
  const [copied, setCopied] = useState(false);

  const allExpanded =
    result.detected_patterns.length > 0 &&
    result.detected_patterns.every((_, idx) => expandedIndices[idx]);

  const togglePattern = (idx: number) => {
    setExpandedIndices((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const toggleAllPatterns = () => {
    const nextValue = !allExpanded;
    const nextState: Record<number, boolean> = {};
    result.detected_patterns.forEach((_, idx) => {
      nextState[idx] = nextValue;
    });
    setExpandedIndices(nextState);
  };

  const handleCopyEvidence = async () => {
    const summaryText = buildPlainTextEvidenceSummary(result);
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      onCopySuccess();
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback for restricted clipboard permissions
      const textarea = document.createElement('textarea');
      textarea.value = summaryText;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'absolute';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      onCopySuccess();
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      aria-labelledby="analysis-result-heading"
      aria-live="polite"
      className="space-y-6"
    >
      {/* Risk Banner */}
      <div
        className={`rounded-2xl glass-panel border p-6 sm:p-8 shadow-2xl shadow-black/40 ${style.containerClass}`}
      >
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4 flex-1 min-w-0">
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25, delay: 0.05 }}
              className={`inline-flex items-center justify-center w-12 h-12 rounded-xl border shrink-0 ${style.iconBoxClass}`}
            >
              <RiskIcon className={`w-6 h-6 ${style.badgeTextClass}`} aria-hidden={true} />
            </motion.div>

            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-semibold tracking-wide">
                <span className={style.badgeTextClass}>{style.label}</span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="text-slate-300 font-normal">
                  {CONFIDENCE_LABELS[result.confidence]}
                </span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="text-slate-300 font-normal">
                  {result.analysis_source === 'ai_and_safety_checks'
                    ? 'AI review + safety checks'
                    : 'Automated safety checks only'}
                </span>
              </div>

              <h2
                id="analysis-result-heading"
                ref={resultHeadingRef}
                tabIndex={-1}
                className="mt-2 text-2xl sm:text-3xl font-semibold text-white tracking-tight focus:outline-none"
              >
                {result.risk_headline}
              </h2>

              <p className="mt-3 text-base sm:text-lg text-slate-100 leading-relaxed max-w-3xl">
                {result.summary}
              </p>

              {result.ai_status_note && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#060C18]/90 border border-[#00D4FF]/25 px-4 py-3 text-sm text-slate-200">
                  <Info className="w-4 h-4 text-[#38E8FF] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{result.ai_status_note}</span>
                </div>
              )}
            </div>
          </div>

          {/* Result utility actions */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleCopyEvidence}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-100 bg-slate-900/90 hover:bg-slate-800 border border-[#00D4FF]/25 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#39FF14]" aria-hidden="true" />
                  <span>Copied summary</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#38E8FF]" aria-hidden="true" />
                  <span>Copy evidence</span>
                </>
              )}
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onCheckAnother}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-200 bg-slate-900/80 hover:bg-slate-800 border border-[#00D4FF]/25 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4 text-[#38E8FF]" aria-hidden="true" />
              <span>Reset</span>
            </motion.button>
          </div>
        </div>
      </div>

      {/* Prominent Immediate Safety Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-panel border border-[#39FF14]/40 rounded-2xl p-6">
          <div className="flex items-center gap-2.5 mb-4">
            <CheckCircle2 className="w-5 h-5 text-[#39FF14] shrink-0" aria-hidden="true" />
            <h3 className="text-lg font-semibold text-white">
              Safe next steps (What to do now)
            </h3>
          </div>
          <ul className="space-y-3 text-sm sm:text-base text-slate-200 leading-relaxed">
            {result.recommended_actions.map((step, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="font-mono-tabular text-xs font-semibold text-[#5BFF7F] mt-1 shrink-0">
                  0{idx + 1}.
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="glass-panel border border-[#FF2A5F]/45 rounded-2xl p-6">
          <div className="flex items-center gap-2.5 mb-4">
            <Ban className="w-5 h-5 text-[#FF4D79] shrink-0" aria-hidden="true" />
            <h3 className="text-lg font-semibold text-white">
              What to avoid
            </h3>
          </div>
          <ul className="space-y-3 text-sm sm:text-base text-slate-200 leading-relaxed">
            {result.avoid_actions.map((avoid, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="text-[#FF5C8A] font-semibold mt-0.5 shrink-0" aria-hidden="true">
                  ×
                </span>
                <span>{avoid}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Evidence-First Breakdown */}
      <div className="glass-panel border border-[#00D4FF]/25 rounded-2xl divide-y divide-[#00D4FF]/15">
        {/* Sender-requested actions */}
        <div className="p-6">
          <h3 className="text-lg font-semibold text-white">
            What this sender appears to want you to do
          </h3>
          {result.requested_actions.length > 0 ? (
            <ul className="mt-3 space-y-2 text-sm sm:text-base text-slate-200">
              {result.requested_actions.map((action, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-[#38E8FF]" aria-hidden="true">•</span>
                  <span>{action}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm sm:text-base text-slate-300">
              No urgent payment, link click, or credential action was requested in the text.
            </p>
          )}
        </div>

        {/* Observed suspicious phrases (when present) */}
        {result.evidence_observed.length > 0 && (
          <div className="p-6">
            <h3 className="text-base font-semibold text-white">
              Observed suspicious phrases &amp; clues
            </h3>
            <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {result.evidence_observed.map((phrase, idx) => (
                <li
                  key={idx}
                  className="font-mono-tabular text-xs sm:text-sm text-slate-200 bg-[#060C18] border border-[#00D4FF]/25 rounded-xl px-3.5 py-2.5 break-words"
                >
                  &ldquo;{phrase}&rdquo;
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Expandable / Collapsible Evidence Pattern Cards */}
        <div className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Eye className="w-5 h-5 text-[#38E8FF] shrink-0" aria-hidden="true" />
              <h3 className="text-lg font-semibold text-white">
                Evidence observed &amp; why it matters
              </h3>
            </div>

            {result.detected_patterns.length > 1 && (
              <button
                type="button"
                onClick={toggleAllPatterns}
                className="px-3 py-1.5 min-h-[36px] text-xs font-medium text-[#38E8FF] hover:text-[#38E8FF] bg-slate-900/80 border border-[#00D4FF]/25 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {allExpanded ? 'Collapse all' : 'Expand all'}
              </button>
            )}
          </div>

          {result.detected_patterns.length > 0 ? (
            <div className="mt-4 space-y-3">
              {result.detected_patterns.map((item, idx) => {
                const isOpen = Boolean(expandedIndices[idx]);
                return (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#060C18]/95 border border-[#00D4FF]/25 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => togglePattern(idx)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-4 px-4 py-3.5 text-left hover:bg-slate-800/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <span className="block text-sm sm:text-base font-semibold text-slate-100">
                          {item.pattern}
                        </span>
                        <span className="block text-xs text-[#38E8FF] mt-0.5">
                          {SOURCE_LABELS[item.source]}
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#38E8FF] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <div className="px-4 pb-4 pt-1 space-y-2.5 border-t border-[#00D4FF]/25">
                            <p className="font-mono-tabular text-xs sm:text-sm text-slate-200 bg-[#060C18] border border-[#00D4FF]/25 rounded-lg px-3.5 py-2.5 break-words">
                              Observed text: &ldquo;{item.evidence}&rdquo;
                            </p>
                            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                              Why it matters: {item.explanation}
                            </p>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-3 text-sm sm:text-base text-slate-300">
              No specific scam tactics or pressure phrases were identified in this text.
            </p>
          )}
        </div>

        {/* Static URL Inspection */}
        {result.url_inspection && (
          <div className="p-6">
            <div className="flex items-center gap-2.5">
              <Link2 className="w-5 h-5 text-[#39FF14] shrink-0" aria-hidden="true" />
              <h3 className="text-lg font-semibold text-white">
                Static web link check (text inspection only)
              </h3>
            </div>
            <div className="mt-3 space-y-2">
              {result.url_inspection.detected_urls.map((url, idx) => (
                <div
                  key={idx}
                  className="font-mono-tabular text-xs sm:text-sm text-[#38E8FF] bg-[#060C18] border border-[#00D4FF]/25 rounded-lg px-3.5 py-2 break-all"
                >
                  {url}
                </div>
              ))}
            </div>
            <ul className="mt-3 space-y-2 text-sm sm:text-base text-slate-300">
              {result.url_inspection.findings.map((finding, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-[#39FF14]" aria-hidden="true">•</span>
                  <span>{finding}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs sm:text-sm text-slate-400 leading-relaxed">
              {result.url_inspection.note}
            </p>
          </div>
        )}

        {/* Unverified Assumptions & AI Limitations */}
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-base font-semibold text-white">
              Unverified assumptions
            </h3>
            <ul className="mt-2.5 space-y-2 text-sm text-slate-300 leading-relaxed">
              {result.unverified_assumptions.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-[#38E8FF]" aria-hidden="true">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-base font-semibold text-white">
              AI &amp; screening limitations
            </h3>
            <ul className="mt-2.5 space-y-2 text-sm text-slate-300 leading-relaxed">
              {result.limitations.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-[#38E8FF]" aria-hidden="true">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Mandatory Low-Risk Non-Guarantee Reminder + Check Another */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl glass-panel border border-[#00D4FF]/25 px-6 py-5">
        <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
          <strong className="text-[#5BFF7F] font-semibold">Important reminder: </strong>
          {result.safety_notice}
        </p>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onCheckAnother}
          className="px-5 py-2.5 min-h-[44px] text-sm font-semibold text-[#38E8FF] bg-slate-900 hover:bg-slate-800 border border-[#00D4FF]/25 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          Check another message
        </motion.button>
      </div>
    </motion.section>
  );
}
