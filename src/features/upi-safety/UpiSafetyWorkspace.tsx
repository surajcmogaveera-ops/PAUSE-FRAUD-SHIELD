import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ClipboardCheck,
  IndianRupee,
  Loader2,
  Network,
  ShieldAlert,
} from 'lucide-react';
import { AnalysisResultView } from '../../components/AnalysisResultView.tsx';
import { UPI_PRESETS } from '../../data/workspacePresets.ts';
import {
  UpiAnalysisResultSchema,
  type ActiveSessionAnalysis,
  type UpiAnalysisResult,
  type UpiInputMode,
  type WorkspaceId,
} from '../../shared/types.ts';

interface UpiSafetyWorkspaceProps {
  onAnalysisComplete: (session: ActiveSessionAnalysis) => void;
  onOpenWorkspace: (id: WorkspaceId) => void;
  onNotify: (text: string, tone?: 'info' | 'success') => void;
}

const INPUT_MODES: { id: UpiInputMode; label: string }[] = [
  { id: 'message', label: 'Payment message / chat' },
  { id: 'upi_link', label: 'upi://pay link' },
  { id: 'qr_text', label: 'QR payment description' },
];

export function UpiSafetyWorkspace({
  onAnalysisComplete,
  onOpenWorkspace,
  onNotify,
}: UpiSafetyWorkspaceProps) {
  const [inputMode, setInputMode] = useState<UpiInputMode>('message');
  const [content, setContent] = useState('');
  const [contextNote, setContextNote] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UpiAnalysisResult | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const loadPreset = (id: string) => {
    const found = UPI_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setInputMode(found.inputMode);
    setContent(found.content);
    setContextNote(found.contextNote);
    setError(null);
    setResult(null);
    onNotify(`Loaded UPI scenario: ${found.title}`, 'info');
  };

  const resetAll = () => {
    setContent('');
    setContextNote('');
    setError(null);
    setResult(null);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAnalyzing) return;

    if (!content.trim()) {
      setError('Please paste the UPI payment message, collect alert, or link text.');
      return;
    }

    setError(null);
    setResult(null);
    setIsAnalyzing(true);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 24000);

    try {
      const response = await fetch('/api/analyze/upi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inputMode,
          content: content.trim(),
          contextNote: contextNote.trim(),
        }),
        signal: controller.signal,
      });

      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const msg =
          payload &&
          typeof payload === 'object' &&
          'error' in payload &&
          typeof (payload as { error?: unknown }).error === 'string'
            ? (payload as { error: string }).error
            : 'UPI safety check could not be completed.';
        setError(msg);
        return;
      }

      const parsed = UpiAnalysisResultSchema.safeParse(payload);
      if (!parsed.success) {
        setError('Unexpected response format from UPI analyzer.');
        return;
      }

      setResult(parsed.data);
      onAnalysisComplete({
        workspaceOrigin: 'upi',
        title: 'UPI & payment safety check',
        channel: 'bank_kyc',
        rawText: content.trim(),
        contextNote: contextNote.trim(),
        result: parsed.data,
        upi: parsed.data,
      });

      window.requestAnimationFrame(() => {
        resultHeadingRef.current?.focus();
      });
    } catch {
      setError('Network error or timeout while checking UPI request.');
    } finally {
      window.clearTimeout(timer);
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="pb-5 border-b border-[#00D4FF]/25">
          <span className="text-xs font-semibold tracking-wider text-[#38E8FF]">
            SYSTEM 3 · INDIAN UPI &amp; PAYMENT SAFETY ANALYZER
          </span>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Check UPI Collect Requests, QR Traps &amp; Refund Claims
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
            PAUSE inspects UPI IDs, collect requests, and QR payment prompts without connecting to your bank or initiating any transaction.
          </p>
        </div>

        {/* Golden UPI Rule Banner */}
        <div className="rounded-xl bg-gradient-to-r from-[#04182E]/80 to-[#031F14]/70 border border-[#39FF14]/45 p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#39FF14] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-sm text-slate-200 leading-relaxed">
            <strong className="text-[#5BFF7F] font-semibold">Golden Rule of UPI:</strong>{' '}
            You <strong>never</strong> enter your UPI PIN, share an OTP, or scan a QR code to <em>receive</em> money, refunds, or cashback. Your UPI PIN only authorizes money to leave your account.
          </p>
        </div>

        {/* Presets */}
        <div className="space-y-2.5">
          <h2 className="text-sm font-semibold text-slate-200">Try a sample UPI scam case</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {UPI_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => loadPreset(preset.id)}
                className="rounded-xl bg-[#060C18] hover:bg-slate-800 border border-[#00D4FF]/25 hover:border-[#39FF14]/45 p-3.5 text-left transition-colors"
              >
                <span className="block text-sm font-semibold text-white">{preset.title}</span>
                <span className="block mt-1 text-xs text-slate-400">{preset.contextNote}</span>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleAnalyze} className="space-y-5">
          <fieldset>
            <legend className="text-sm font-semibold text-slate-100 mb-2.5">
              What did you receive?
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {INPUT_MODES.map((m) => {
                const active = inputMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setInputMode(m.id)}
                    aria-pressed={active}
                    className={`px-4 py-2.5 min-h-[44px] rounded-xl border text-sm font-medium text-left transition-colors ${
                      active
                        ? 'bg-gradient-to-r from-[#00D4FF]/15 to-[#39FF14]/15 border-[#00D4FF]/65 text-white'
                        : 'bg-[#060C18] border-[#00D4FF]/25 text-slate-300 hover:border-[#00D4FF]/40'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor="upi-content" className="block text-sm font-semibold text-slate-100 mb-2">
              Paste payment request, `upi://pay` link, or refund claim
            </label>
            <textarea
              id="upi-content"
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Example: 'Approve this PhonePe collect request and enter your UPI PIN to receive your Rs. 5,000 refund...'"
              className="w-full rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] px-4 py-3 text-sm sm:text-base text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div>
            <label htmlFor="upi-context" className="block text-sm font-semibold text-slate-100 mb-2">
              Context (Optional)
            </label>
            <input
              id="upi-context"
              type="text"
              value={contextNote}
              onChange={(e) => setContextNote(e.target.value)}
              placeholder="Example: Stranger buying furniture on OLX"
              className="w-full min-h-[46px] rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] px-4 text-sm sm:text-base text-slate-100 placeholder:text-slate-500"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-950/60 border border-[#FF2A5F]/55 px-4 py-3 text-sm text-red-100"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <motion.button
              type="submit"
              disabled={isAnalyzing}
              whileTap={isAnalyzing ? undefined : { scale: 0.98 }}
              className="inline-flex items-center gap-2.5 px-6 py-3 min-h-[48px] rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] disabled:opacity-60 text-slate-950 text-base font-semibold shadow-sm shadow-black/25"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span>Checking payment safety...</span>
                </>
              ) : (
                <>
                  <IndianRupee className="w-5 h-5" aria-hidden="true" />
                  <span>Check UPI payment safety</span>
                </>
              )}
            </motion.button>

            <button
              type="button"
              onClick={resetAll}
              disabled={isAnalyzing}
              className="px-4 py-3 min-h-[48px] text-sm font-medium text-slate-200 bg-slate-900/80 hover:bg-slate-800 border border-[#00D4FF]/25 rounded-xl"
            >
              Reset
            </button>
          </div>
        </form>
      </section>

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => onOpenWorkspace('graph')}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-[#38E8FF] bg-[#00D4FF]/10 hover:bg-[#00D4FF]/20 border border-[#00D4FF]/25 rounded-xl"
              >
                <Network className="w-4 h-4" aria-hidden="true" />
                <span>Inspect in Intelligence Graph</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkspace('verification')}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-[#5BFF7F] bg-blue-500/10 hover:bg-blue-500/20 border border-[#39FF14]/45 rounded-xl"
              >
                <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                <span>Open Guided Verification</span>
              </button>
            </div>

            {/* UPI Specific Breakdown */}
            <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-5">
              <h2 className="text-lg font-semibold text-white">
                UPI intent &amp; payment pattern breakdown
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4 space-y-2">
                  <span className="text-xs font-semibold text-[#38E8FF]">
                    DETECTED PAYMENT PATTERN
                  </span>
                  <p className="text-base font-semibold text-white">
                    {result.upi_details.payment_pattern.replace(/_/g, ' ')}
                  </p>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {result.upi_details.pattern_explanation}
                  </p>
                </div>

                <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4 space-y-2">
                  <span className="text-xs font-semibold text-[#39FF14]">
                    PARSED UPI DETAILS
                  </span>
                  {result.upi_details.detected_vpas.length > 0 ? (
                    <p className="font-mono-tabular text-xs sm:text-sm text-slate-200 break-all">
                      UPI ID(s): {result.upi_details.detected_vpas.join(', ')}
                    </p>
                  ) : (
                    <p className="text-sm text-slate-400">No explicit UPI VPA ID found in text.</p>
                  )}
                  {result.upi_details.payee_name && (
                    <p className="text-xs text-slate-300">
                      Listed payee name: {result.upi_details.payee_name}
                    </p>
                  )}
                  {result.upi_details.amount && (
                    <p className="font-mono-tabular text-xs text-red-200">
                      Requested amount: Rs. {result.upi_details.amount}
                    </p>
                  )}
                  {result.upi_details.transaction_note && (
                    <p className="text-xs text-slate-300">
                      Note: {result.upi_details.transaction_note}
                    </p>
                  )}
                </div>
              </div>

              {result.upi_red_flags.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-slate-100">UPI warning indicators</h3>
                  <ul className="space-y-1.5 text-sm text-slate-200">
                    {result.upi_red_flags.map((flag, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-[#FF5C8A]" aria-hidden="true">•</span>
                        <span>{flag}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <AnalysisResultView
              result={result}
              resultHeadingRef={resultHeadingRef}
              onCheckAnother={resetAll}
              onCopySuccess={() => onNotify('UPI safety summary copied', 'success')}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
