import React from 'react';
import { motion } from 'motion/react';
import {
  Briefcase,
  Landmark,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquare,
  Package,
  PhoneCall,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { SAMPLE_SCENARIOS, type SampleScenario } from '../data/sampleScenarios.ts';
import {
  CHANNEL_LABELS,
  CHANNEL_OPTIONS,
  MAX_CONTENT_LENGTH,
  MAX_CONTEXT_NOTE_LENGTH,
  type ChannelType,
} from '../shared/types.ts';

interface ScamCheckerProps {
  channel: ChannelType;
  onChannelChange: (channel: ChannelType) => void;
  content: string;
  onContentChange: (content: string) => void;
  contextNote: string;
  onContextNoteChange: (note: string) => void;
  activeScenarioId: string | null;
  onSelectScenario: (scenario: SampleScenario) => void;
  onClear: () => void;
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
  validationError: string | null;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
}

const CHANNEL_ICONS: Record<ChannelType, React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>> = {
  sms: MessageSquare,
  whatsapp: MessageCircle,
  email: Mail,
  url: Link2,
  bank_kyc: Landmark,
  courier: Package,
  job_offer: Briefcase,
  call_transcript: PhoneCall,
};

export function ScamChecker({
  channel,
  onChannelChange,
  content,
  onContentChange,
  contextNote,
  onContextNoteChange,
  activeScenarioId,
  onSelectScenario,
  onClear,
  onSubmit,
  isLoading,
  validationError,
  textareaRef,
}: ScamCheckerProps) {
  const charCount = content.length;
  const isOverLimit = charCount > MAX_CONTENT_LENGTH;

  return (
    <motion.section
      id="checker"
      aria-labelledby="checker-heading"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
      className="relative rounded-2xl glass-panel border border-[#00D4FF]/25 shadow-2xl shadow-black/60 p-6 sm:p-8"
    >
      {/* Workspace header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-6 border-b border-[#00D4FF]/25">
        <div>
          <span className="text-xs font-semibold tracking-wider text-[#38E8FF]">
            PRE-ACTION WORKSPACE
          </span>
          <h2
            id="checker-heading"
            className="mt-1 text-xl sm:text-2xl font-semibold text-white tracking-tight"
          >
            Check a suspicious message, link, or call
          </h2>
          <p className="mt-1.5 text-sm sm:text-base text-slate-300 leading-relaxed">
            Paste what you received before replying, clicking a link, or sending money.
          </p>
        </div>

        {(content.trim().length > 0 || contextNote.trim().length > 0) && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onClear}
            disabled={isLoading}
            className="inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-200 bg-slate-900/80 hover:bg-slate-800 border border-[#00D4FF]/25 rounded-xl transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4 text-[#38E8FF]" aria-hidden="true" />
            <span>Clear analysis</span>
          </motion.button>
        )}
      </div>

      {/* 7 Sample Scenarios */}
      <div id="examples" className="py-6 border-b border-[#00D4FF]/25">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
          <h3 className="text-sm font-semibold text-slate-100">
            Try a realistic sample scenario
          </h3>
          <span className="text-xs text-slate-400">
            Synthetic test cases · Includes a safe reminder to test false alarms
          </span>
        </div>

        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
          role="group"
          aria-label="Sample scam and safe message scenarios"
        >
          {SAMPLE_SCENARIOS.map((scenario) => {
            const isSelected = activeScenarioId === scenario.id;
            return (
              <motion.button
                key={scenario.id}
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onSelectScenario(scenario)}
                disabled={isLoading}
                aria-pressed={isSelected}
                className={`flex flex-col justify-between gap-1 px-3.5 py-2.5 min-h-[56px] rounded-xl border text-left transition-colors disabled:opacity-50 ${
                  isSelected
                    ? 'bg-gradient-to-r from-[#00D4FF]/15 to-[#39FF14]/15 border-[#00D4FF]/65 text-white shadow-sm shadow-black/20'
                    : 'bg-[#060C18]/90 border-[#00D4FF]/25 text-slate-200 hover:border-[#00D4FF]/40 hover:bg-[#06162B]'
                }`}
              >
                <span className="text-xs sm:text-sm font-medium leading-snug line-clamp-1">
                  {scenario.title}
                </span>
                <span className="text-[11px] text-slate-400 leading-none">
                  {scenario.categoryLabel} · {scenario.expectedDemoOutcome}
                </span>
              </motion.button>
            );
          })}
        </div>
      </div>

      <form onSubmit={onSubmit} noValidate className="pt-6 space-y-6">
        {/* Step 1: 8 Supported Channels */}
        <fieldset>
          <legend className="text-sm font-semibold text-slate-100 mb-3">
            1. Where did this reach you?
          </legend>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {CHANNEL_OPTIONS.map((option) => {
              const isSelected = channel === option;
              const Icon = CHANNEL_ICONS[option];
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => onChannelChange(option)}
                  aria-pressed={isSelected}
                  className={`relative flex items-center gap-2.5 px-3.5 py-2.5 min-h-[48px] text-sm font-medium rounded-xl border text-left transition-colors ${
                    isSelected
                      ? 'border-[#39FF14]/70 text-white'
                      : 'bg-[#060C18]/90 border-[#00D4FF]/25 text-slate-300 hover:border-[#00D4FF]/40 hover:text-white'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="activeChannelPill"
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#00D4FF]/15 to-[#39FF14]/15 pointer-events-none"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-4 h-4 shrink-0 ${
                      isSelected ? 'text-[#39FF14]' : 'text-[#38BDF8]'
                    }`}
                    aria-hidden={true}
                  />
                  <span className="relative z-10 block truncate">{CHANNEL_LABELS[option]}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Step 2: Content Input */}
        <div>
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 mb-2">
            <label htmlFor="scam-content" className="text-sm font-semibold text-slate-100">
              2. Paste the suspicious message, link, or call notes
            </label>
            <span
              className={`text-xs font-mono-tabular ${
                isOverLimit ? 'text-[#FF5C8A] font-semibold' : 'text-slate-400'
              }`}
            >
              {charCount.toLocaleString()} / {MAX_CONTENT_LENGTH.toLocaleString()} characters
            </span>
          </div>

          <textarea
            ref={textareaRef}
            id="scam-content"
            name="content"
            rows={6}
            value={content}
            onChange={(e) => onContentChange(e.target.value)}
            aria-describedby="privacy-reminder content-error"
            aria-invalid={Boolean(validationError || isOverLimit)}
            placeholder="Example: 'Your bank KYC has expired. Click http://... and enter your OTP within 2 hours or your account will be blocked.'"
            className="w-full rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] px-4 py-3.5 text-base text-slate-100 placeholder:text-slate-500 leading-relaxed resize-y transition-colors"
          />

          <p id="privacy-reminder" className="mt-2 text-xs sm:text-sm text-slate-400">
            Privacy reminder: Never type your own real OTP, PIN, password, Aadhaar, or bank account number.
          </p>
        </div>

        {/* Step 3: Optional Context */}
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <label htmlFor="context-note" className="text-sm font-medium text-slate-200">
              3. Who do they claim to be, or anything unusual? (Optional)
            </label>
            <span className="text-xs font-mono-tabular text-slate-400">
              {contextNote.length}/{MAX_CONTEXT_NOTE_LENGTH}
            </span>
          </div>
          <input
            id="context-note"
            name="contextNote"
            type="text"
            maxLength={MAX_CONTEXT_NOTE_LENGTH}
            value={contextNote}
            onChange={(e) => onContextNoteChange(e.target.value)}
            placeholder="Example: Unknown 10-digit mobile number claiming to be my bank or police"
            className="w-full min-h-[46px] rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] px-4 py-2.5 text-sm sm:text-base text-slate-100 placeholder:text-slate-500 transition-colors"
          />
        </div>

        {/* Validation Error */}
        {validationError && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            id="content-error"
            role="alert"
            className="rounded-xl bg-red-950/60 border border-[#FF2A5F]/55 px-4 py-3 text-sm text-red-100"
          >
            {validationError}
          </motion.div>
        )}

        {/* Primary Action */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-2">
          <motion.button
            type="submit"
            disabled={isLoading}
            whileHover={isLoading ? undefined : { y: -1 }}
            whileTap={isLoading ? undefined : { scale: 0.98 }}
            className="inline-flex items-center justify-center gap-2.5 min-h-[50px] px-7 py-3 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 text-base font-semibold shadow-lg shadow-black/20 transition-colors whitespace-nowrap shrink-0"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Checking warning signs...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                <span>Check for scam signs</span>
              </>
            )}
          </motion.button>

          <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-400">
            <Sparkles className="w-4 h-4 text-[#39FF14] shrink-0" aria-hidden="true" />
            <span>AI context review + strict safety rules · Never stored</span>
          </div>
        </div>
      </form>
    </motion.section>
  );
}
