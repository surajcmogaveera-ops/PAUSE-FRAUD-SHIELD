import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Circle, ClipboardCheck, Info, ShieldAlert } from 'lucide-react';
import { buildVerificationPlan } from '../../shared/verificationEngine.ts';
import type { ActiveSessionAnalysis, WorkspaceId } from '../../shared/types.ts';

interface GuidedVerificationWorkspaceProps {
  activeSession: ActiveSessionAnalysis | null;
  checkedStepIds: Record<string, boolean>;
  onToggleStep: (stepId: string) => void;
  onOpenWorkspace: (id: WorkspaceId) => void;
}

export function GuidedVerificationWorkspace({
  activeSession,
  checkedStepIds,
  onToggleStep,
  onOpenWorkspace,
}: GuidedVerificationWorkspaceProps) {
  const [showAllPrecautions, setShowAllPrecautions] = useState(true);

  const plan = useMemo(() => {
    if (!activeSession) return null;
    return buildVerificationPlan(activeSession);
  }, [activeSession]);

  if (!activeSession || !plan) {
    return (
      <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-8 text-center space-y-5">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-500/10 border border-[#39FF14]/45 text-[#39FF14] mx-auto">
          <ClipboardCheck className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="max-w-lg mx-auto space-y-2">
          <h1 className="text-2xl font-semibold text-white">Guided Verification Assistant</h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            First screen a suspicious message, screenshot, conversation, or UPI request. PAUSE will generate a step-by-step independent verification checklist tailored to what the sender claims.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenWorkspace('message')}
          className="px-5 py-2.5 min-h-[44px] rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] text-slate-950 text-sm font-semibold"
        >
          Start a message check
        </button>
      </section>
    );
  }

  const completedCount = plan.steps.filter((s) => Boolean(checkedStepIds[s.id])).length;

  return (
    <div className="space-y-6">
      <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[#00D4FF]/25">
          <div>
            <span className="text-xs font-semibold tracking-wider text-[#38E8FF]">
              SYSTEM 5 · GUIDED VERIFICATION ASSISTANT
            </span>
            <h1 className="mt-1 text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              Step-by-Step Safety Checklist
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Claimed sender identity: <strong className="text-white">{plan.claimedIdentity}</strong>
            </p>
          </div>
          <div className="text-right shrink-0">
            <span className="font-mono-tabular text-lg font-semibold text-[#39FF14]">
              {completedCount} / {plan.steps.length}
            </span>
            <span className="block text-xs text-slate-400">steps completed</span>
          </div>
        </div>

        {/* Non-Verification Boundary Notice */}
        <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4 flex items-start gap-3">
          <Info className="w-5 h-5 text-[#38E8FF] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-sm text-slate-200 leading-relaxed">{plan.boundaryNotice}</p>
        </div>

        {/* Interactive Checklist */}
        <ol className="space-y-3">
          {plan.steps.map((step) => {
            const checked = Boolean(checkedStepIds[step.id]);
            return (
              <li key={step.id}>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.99 }}
                  onClick={() => onToggleStep(step.id)}
                  aria-pressed={checked}
                  className={`w-full rounded-xl border p-4 sm:p-5 text-left transition-colors flex items-start gap-4 ${
                    checked
                      ? 'bg-emerald-950/35/70 border-[#39FF14]/45'
                      : 'bg-[#060C18] border-[#00D4FF]/25 hover:border-[#00D4FF]/40'
                  }`}
                >
                  <span className="mt-0.5 shrink-0">
                    {checked ? (
                      <CheckCircle2 className="w-5 h-5 text-[#39FF14]" aria-hidden="true" />
                    ) : (
                      <Circle className="w-5 h-5 text-[#38BDF8]" aria-hidden="true" />
                    )}
                  </span>
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-xs font-semibold text-[#38E8FF]">
                        Step 0{step.stepNumber}
                      </span>
                      <span
                        className={`text-base font-semibold ${
                          checked ? 'text-[#86EFAC] line-through' : 'text-white'
                        }`}
                      >
                        {step.title}
                      </span>
                    </div>
                    <p className="text-sm text-slate-300 leading-relaxed">{step.instruction}</p>
                    {step.criticalGuardrail && (
                      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-200 pt-1">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{step.criticalGuardrail}</span>
                      </p>
                    )}
                  </div>
                </motion.button>
              </li>
            );
          })}
        </ol>

        {/* Final Precautions */}
        <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">Final safety precautions</h2>
            <button
              type="button"
              onClick={() => setShowAllPrecautions((p) => !p)}
              className="text-xs font-medium text-[#38E8FF] hover:text-[#38E8FF]"
            >
              {showAllPrecautions ? 'Hide' : 'Show'}
            </button>
          </div>
          {showAllPrecautions && (
            <ul className="space-y-2 text-sm text-slate-200">
              {plan.finalPrecautions.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="text-[#39FF14]" aria-hidden="true">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
