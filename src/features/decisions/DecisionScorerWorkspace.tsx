import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Gauge,
  Loader2,
  Scale,
  Sparkles,
} from 'lucide-react';
import type {
  ActiveSessionAnalysis,
  DecisionEvaluationResponse,
} from '../../shared/types.ts';

interface DecisionScorerWorkspaceProps {
  activeSession?: ActiveSessionAnalysis | null;
  onNotify?: (text: string, tone?: 'info' | 'success') => void;
}

const DECISION_PRESETS = [
  {
    id: 'digital_arrest',
    label: 'Digital Arrest Threat',
    content:
      'CBI Cyber Cell: Your Aadhaar was used in money laundering. Do not tell anyone. Stay on Skype video call and transfer Rs 50,000 refundable bond via UPI immediately or face arrest.',
    contextNote: 'Caller claiming to be CBI Inspector',
  },
  {
    id: 'upi_refund',
    label: 'UPI Refund PIN Trap',
    content:
      'To receive your Rs 2,500 marketplace refund, approve the pending UPI collect request and enter your 6-digit UPI PIN within 5 minutes.',
    contextNote: 'Buyer sent payment link on WhatsApp',
  },
  {
    id: 'routine_clinic',
    label: 'Routine Clinic Reminder',
    content:
      'Reminder: Your dental check-up at City Dental Clinic is scheduled for tomorrow at 10:30 AM. Reply YES to confirm or call our front desk directly.',
    contextNote: 'Appointment SMS',
  },
];

const CATEGORY_LABELS: Record<string, string> = {
  bank_kyc: 'Bank / KYC Phishing',
  benign_routine: 'Routine / Benign',
  courier_customs: 'Courier / Customs',
  digital_arrest: 'Digital Arrest Impersonation',
  job_investment: 'Job / Investment Offer',
  upi_payment: 'UPI / Payment Trap',
  other: 'Other Suspicious Pattern',
};

function formatPct(prob: number): string {
  return `${Math.round(Math.max(0, Math.min(1, prob)) * 100)}%`;
}

export function DecisionScorerWorkspace({
  activeSession,
  onNotify,
}: DecisionScorerWorkspaceProps) {
  const [content, setContent] = useState('');
  const [contextNote, setContextNote] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DecisionEvaluationResponse | null>(null);

  const handleLoadActiveScan = () => {
    if (!activeSession) return;
    setContent(activeSession.rawText);
    setContextNote(activeSession.contextNote);
    setError(null);
    onNotify?.('Loaded active scan text into Decision Scorer', 'info');
  };

  const handleLoadPreset = (presetId: string) => {
    const preset = DECISION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setContent(preset.content);
    setContextNote(preset.contextNote);
    setError(null);
    setResult(null);
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    if (!content.trim()) {
      setError('Please paste message or script text to evaluate.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/decisions/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: content.trim(),
          contextNote: contextNote.trim(),
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | DecisionEvaluationResponse
        | { error?: string }
        | null;

      if (!response.ok || !data || !('noulGates' in data)) {
        const msg =
          data && 'error' in data && typeof data.error === 'string'
            ? data.error
            : 'Could not evaluate with Gemini Decision 1 right now.';
        setError(msg);
        return;
      }

      setResult(data);
    } catch {
      setError('Network error while contacting the Decision Scorer endpoint.');
    } finally {
      setIsLoading(false);
    }
  };

  const sortedCategories = result
    ? Object.entries(result.categoryChoice.probabilities).sort(([, a], [, b]) => b - a)
    : [];

  const sortedRubricLevels = result
    ? Object.entries(result.severityRubric.probabilities).sort(
        ([a], [b]) => Number(a) - Number(b),
      )
    : [];

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <span className="text-xs font-semibold tracking-wider text-[#38E8FF]">
          CALIBRATED RISK ENGINE · GEMINI DECISION 1
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Calibrated Decision Scorer
        </h1>
        <p className="text-sm sm:text-base text-slate-300 max-w-3xl leading-relaxed">
          Evaluate suspicious messages across four calibrated yes/no threat gates, scam category probabilities, and an ordered 0–4 severity rubric.
        </p>
      </div>

      {/* Presets & Active Session Bridge */}
      <div className="flex flex-wrap items-center gap-2.5">
        {activeSession && (
          <button
            type="button"
            onClick={handleLoadActiveScan}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#39FF14]/12 hover:bg-[#39FF14]/22 border border-[#39FF14]/50 text-[#5BFF7F] transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Load active scan ({activeSession.title})</span>
          </button>
        )}
        {DECISION_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => handleLoadPreset(preset.id)}
            className="px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-900/85 hover:bg-slate-800 border border-[#00D4FF]/25 hover:border-[#00D4FF]/65 text-[#38E8FF] transition-colors"
          >
            Sample: {preset.label}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleEvaluate}
        className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-5"
      >
        <div className="space-y-2">
          <label htmlFor="decision-input" className="block text-sm font-medium text-slate-200">
            Message, transcript, or payment claim to score
          </label>
          <textarea
            id="decision-input"
            rows={5}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Paste SMS, WhatsApp text, call notes, or payment instructions..."
            className="w-full rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] focus:outline-none px-4 py-3 text-sm text-white placeholder:text-slate-500"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="decision-context" className="block text-sm font-medium text-slate-200">
            Who claims to have sent this? (Optional)
          </label>
          <input
            id="decision-context"
            type="text"
            value={contextNote}
            onChange={(e) => setContextNote(e.target.value)}
            placeholder="e.g., Unknown number claiming to be bank KYC officer"
            className="w-full rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] focus:outline-none px-4 py-2.5 text-sm text-white placeholder:text-slate-500"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 p-4 rounded-xl bg-[#FF2A5F]/12 border border-[#FF2A5F]/55 text-[#FFD6DF] text-sm"
          >
            <AlertCircle className="w-4 h-4 text-[#FF5C8A] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-slate-950 bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] shadow-[0_0_18px_rgba(0,212,255,0.2)] disabled:opacity-60 transition-colors"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Scoring with Gemini Decision 1...</span>
              </>
            ) : (
              <>
                <Scale className="w-4 h-4" aria-hidden="true" />
                <span>Run Calibrated Score</span>
              </>
            )}
          </button>
        </div>
      </form>

      {result && (
        <div className="space-y-6">
          {/* Severity Rubric Overview */}
          <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#38E8FF]">
                  <Gauge className="w-4 h-4 text-[#39FF14]" aria-hidden="true" />
                  <span>ORDERED SEVERITY RUBRIC (0–4)</span>
                </div>
                <h2 className="text-xl font-bold text-white">
                  {result.severityRubric.topLevelLabel || 'Calibrated Severity Estimate'}
                </h2>
              </div>

              <div className="flex items-baseline gap-3 bg-[#060C18] border border-[#00D4FF]/25 rounded-xl px-4 py-3">
                <span className="text-xs text-slate-400 uppercase tracking-wider">Expected Score</span>
                <span className="text-2xl font-bold font-mono-tabular text-[#39FF14]">
                  {result.severityRubric.expectedScore.toFixed(2)}
                </span>
                <span className="text-xs text-slate-400 font-mono-tabular">
                  / {result.severityRubric.maxScore.toFixed(1)}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              {sortedRubricLevels.map(([levelKey, prob]) => {
                const label = result.severityRubric.legend[levelKey] ?? `Level ${levelKey}`;
                const pct = Math.round(prob * 100);
                return (
                  <div key={levelKey} className="space-y-1">
                    <div className="flex items-center justify-between gap-4 text-xs">
                      <span className="text-slate-200 truncate">
                        <strong className="text-[#38E8FF] font-mono-tabular mr-1.5">
                          L{levelKey}
                        </strong>
                        {label}
                      </span>
                      <span className="font-mono-tabular text-slate-200 shrink-0">{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#060C18] overflow-hidden border border-[#00D4FF]/25">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#00D4FF] to-[#39FF14]"
                        style={{ width: `${Math.max(2, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Noul Binary Threat Gates */}
            <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-semibold text-white">Calibrated Binary Threat Gates</h2>
              <div className="space-y-3.5">
                {result.noulGates.map((gate) => {
                  const pct = Math.round(gate.probabilityYes * 100);
                  return (
                    <div
                      key={gate.id}
                      className="p-3.5 rounded-xl bg-[#060C18]/90 border border-[#00D4FF]/25 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2">
                          {gate.triggered ? (
                            <AlertCircle
                              className="w-4 h-4 text-amber-300 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                          ) : (
                            <CheckCircle2
                              className="w-4 h-4 text-[#39FF14] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                          )}
                          <span className="text-sm text-slate-100 leading-snug">{gate.label}</span>
                        </div>
                        <span
                          className={`text-xs font-mono-tabular font-semibold shrink-0 ${
                            gate.triggered ? 'text-amber-300' : 'text-[#39FF14]'
                          }`}
                        >
                          {pct}% YES
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            gate.triggered ? 'bg-amber-400' : 'bg-[#39FF14]'
                          }`}
                          style={{ width: `${Math.max(2, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Category Probability Distribution */}
            <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-white">Scam Category Classification</h2>
                <span className="text-xs font-semibold text-[#39FF14] font-mono-tabular">
                  {formatPct(result.categoryChoice.confidence)} conf.
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900 border border-[#39FF14]/45 text-sm text-white">
                Top match:{' '}
                <strong className="text-[#39FF14]">
                  {CATEGORY_LABELS[result.categoryChoice.chosenCategory] ??
                    result.categoryChoice.chosenCategory}
                </strong>
              </div>

              <div className="space-y-3">
                {sortedCategories.map(([catKey, prob]) => {
                  const pct = Math.round(prob * 100);
                  const isTop = catKey === result.categoryChoice.chosenCategory;
                  return (
                    <div key={catKey} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className={isTop ? 'text-white font-semibold' : 'text-slate-300'}>
                          {CATEGORY_LABELS[catKey] ?? catKey}
                        </span>
                        <span className="font-mono-tabular text-slate-200">{pct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#060C18] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isTop ? 'bg-[#39FF14]' : 'bg-slate-600'
                          }`}
                          style={{ width: `${Math.max(2, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
