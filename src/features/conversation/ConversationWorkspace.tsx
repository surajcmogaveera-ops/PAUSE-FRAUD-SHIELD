import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ClipboardCheck,
  Loader2,
  Network,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { AnalysisResultView } from '../../components/AnalysisResultView.tsx';
import { CONVERSATION_PRESETS } from '../../data/workspacePresets.ts';
import {
  CHANNEL_LABELS,
  ConversationAnalysisResultSchema,
  type ActiveSessionAnalysis,
  type ChannelType,
  type ConversationAnalysisResult,
  type ConversationTurnInput,
  type RiskLevel,
  type WorkspaceId,
} from '../../shared/types.ts';

interface ConversationWorkspaceProps {
  onAnalysisComplete: (session: ActiveSessionAnalysis) => void;
  onOpenWorkspace: (id: WorkspaceId) => void;
  onNotify: (text: string, tone?: 'info' | 'success') => void;
}

const RISK_LABEL: Record<RiskLevel, string> = {
  HIGH: 'High Risk',
  NEEDS_CAUTION: 'Needs Caution',
  NO_OBVIOUS_WARNING_SIGNS: 'Low Risk Signals',
};

const RISK_COLOR: Record<RiskLevel, string> = {
  HIGH: 'text-[#FF5C8A] border-red-400/45 bg-red-950/35',
  NEEDS_CAUTION: 'text-amber-200 border-amber-400/45 bg-amber-950/35',
  NO_OBVIOUS_WARNING_SIGNS: 'text-[#5BFF7F] border-[#39FF14]/45 bg-emerald-950/35/65',
};

export function ConversationWorkspace({
  onAnalysisComplete,
  onOpenWorkspace,
  onNotify,
}: ConversationWorkspaceProps) {
  const [channel, setChannel] = useState<ChannelType>('whatsapp');
  const [contextNote, setContextNote] = useState('');
  const [messages, setMessages] = useState<ConversationTurnInput[]>([
    { id: 't1', sender: 'sender', timestampLabel: 'Message 1', text: '' },
  ]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConversationAnalysisResult | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const loadPreset = (presetId: string) => {
    const found = CONVERSATION_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setChannel(found.channel);
    setContextNote(found.contextNote);
    setMessages(found.messages.map((m) => ({ ...m })));
    setError(null);
    setResult(null);
    onNotify(`Loaded conversation preset: ${found.title}`, 'info');
  };

  const addMessage = () => {
    if (messages.length >= 25) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `t-${Date.now()}-${prev.length + 1}`,
        sender: 'sender',
        timestampLabel: `Message ${prev.length + 1}`,
        text: '',
      },
    ]);
  };

  const updateMessage = (id: string, patch: Partial<ConversationTurnInput>) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const removeMessage = (id: string) => {
    if (messages.length <= 1) return;
    setMessages((prev) => prev.filter((m) => m.id !== id));
  };

  const resetAll = () => {
    setContextNote('');
    setMessages([{ id: 't1', sender: 'sender', timestampLabel: 'Message 1', text: '' }]);
    setError(null);
    setResult(null);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAnalyzing) return;

    const cleaned = messages.map((m) => ({ ...m, text: m.text.trim() }));
    if (cleaned.some((m) => !m.text)) {
      setError('Every message turn in the timeline must have text (or remove empty turns).');
      return;
    }

    setError(null);
    setResult(null);
    setIsAnalyzing(true);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 24000);

    try {
      const response = await fetch('/api/analyze/conversation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          contextNote: contextNote.trim(),
          messages: cleaned,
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
            : 'Conversation check could not be completed.';
        setError(msg);
        return;
      }

      const parsed = ConversationAnalysisResultSchema.safeParse(payload);
      if (!parsed.success) {
        setError('Unexpected response format from conversation analyzer.');
        return;
      }

      setResult(parsed.data);
      onAnalysisComplete({
        workspaceOrigin: 'conversation',
        title: `Conversation timeline (${cleaned.length} messages)`,
        channel,
        rawText: cleaned.map((m) => m.text).join('\n'),
        contextNote: contextNote.trim(),
        result: parsed.data,
        conversation: parsed.data,
      });

      window.requestAnimationFrame(() => {
        resultHeadingRef.current?.focus();
      });
    } catch {
      setError('Connection error or timeout while checking conversation.');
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
            SYSTEM 2 · CONVERSATION INTELLIGENCE ENGINE
          </span>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold text-white tracking-tight">
            Chronological Timeline &amp; Escalation Analyzer
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
            Add messages in the order they arrived to detect how urgency, secrecy, impersonation, and payment demands escalate over time.
          </p>
        </div>

        {/* Presets */}
        <div className="space-y-2.5">
          <h2 className="text-sm font-semibold text-slate-200">
            Try a sample conversation timeline
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {CONVERSATION_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => loadPreset(preset.id)}
                className="rounded-xl bg-[#060C18] hover:bg-slate-800 border border-[#00D4FF]/25 hover:border-[#39FF14]/45 p-3.5 text-left transition-colors"
              >
                <span className="block text-sm font-semibold text-white">{preset.title}</span>
                <span className="block mt-1 text-xs text-slate-400">{preset.subtitle}</span>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleAnalyze} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="conv-channel" className="block text-sm font-semibold text-slate-100 mb-2">
                Conversation channel
              </label>
              <select
                id="conv-channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value as ChannelType)}
                className="w-full min-h-[46px] rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] px-3.5 text-sm sm:text-base text-slate-100"
              >
                {(['whatsapp', 'sms', 'email', 'call_transcript'] as ChannelType[]).map((opt) => (
                  <option key={opt} value={opt}>
                    {CHANNEL_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="conv-context" className="block text-sm font-semibold text-slate-100 mb-2">
                Who is messaging? (Optional)
              </label>
              <input
                id="conv-context"
                type="text"
                value={contextNote}
                onChange={(e) => setContextNote(e.target.value)}
                placeholder="Example: Unknown number claiming courier customs"
                className="w-full min-h-[46px] rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] px-4 text-sm sm:text-base text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Message Turns */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-100">
                Chronological messages ({messages.length} / 25)
              </span>
              <button
                type="button"
                onClick={addMessage}
                disabled={messages.length >= 25}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold text-[#5BFF7F] bg-blue-500/10 hover:bg-blue-500/20 border border-[#39FF14]/45 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add message</span>
              </button>
            </div>

            <div className="space-y-3">
              {messages.map((msg, idx) => (
                <div
                  key={msg.id}
                  className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-xs font-semibold text-[#39FF14]">
                        #{idx + 1}
                      </span>
                      <select
                        aria-label={`Sender for message ${idx + 1}`}
                        value={msg.sender}
                        onChange={(e) =>
                          updateMessage(msg.id, { sender: e.target.value as 'sender' | 'user' })
                        }
                        className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-100"
                      >
                        <option value="sender">Other person / Sender</option>
                        <option value="user">Your reply</option>
                      </select>
                      <input
                        aria-label={`Time label for message ${idx + 1}`}
                        type="text"
                        value={msg.timestampLabel}
                        onChange={(e) => updateMessage(msg.id, { timestampLabel: e.target.value })}
                        placeholder="e.g. 10:05 AM"
                        className="w-32 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200"
                      />
                    </div>
                    {messages.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeMessage(msg.id)}
                        aria-label={`Remove message ${idx + 1}`}
                        className="p-1.5 rounded-lg text-[#FF5C8A] hover:bg-red-950/50"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <textarea
                    aria-label={`Message ${idx + 1} text`}
                    rows={2}
                    value={msg.text}
                    onChange={(e) => updateMessage(msg.id, { text: e.target.value })}
                    placeholder="Paste what was said in this message..."
                    className="w-full rounded-lg bg-[#041022] border border-[#00D4FF]/25 focus:border-[#39FF14] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
                  />
                </div>
              ))}
            </div>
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
                  <span>Analyzing timeline...</span>
                </>
              ) : (
                <>
                  <TrendingUp className="w-5 h-5" aria-hidden="true" />
                  <span>Analyze conversation timeline</span>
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

      {/* Timeline Result */}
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

            {/* Escalation & Turn-by-Turn Timeline */}
            <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#00D4FF]/25">
                <div>
                  <h2 className="text-lg font-semibold text-white">
                    Message-by-message risk timeline
                  </h2>
                  <p className="mt-1 text-sm text-slate-300">{result.escalation_summary}</p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${
                    result.escalation_detected
                      ? 'bg-red-950/40 border-red-400/45 text-red-200'
                      : 'bg-[#060C18] border-[#00D4FF]/25 text-slate-200'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {result.escalation_detected
                      ? 'Escalation across turns detected'
                      : 'No turn-to-turn escalation'}
                  </span>
                </span>
              </div>

              <ol className="space-y-4">
                {result.turn_findings.map((turn) => {
                  const TurnIcon =
                    turn.turn_risk === 'HIGH'
                      ? ShieldAlert
                      : turn.turn_risk === 'NEEDS_CAUTION'
                        ? AlertTriangle
                        : ShieldCheck;
                  return (
                    <li
                      key={turn.id}
                      className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-slate-300">
                          <span className="font-mono-tabular font-semibold text-[#38E8FF]">
                            Turn {turn.order}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-white">
                            {turn.sender === 'sender' ? 'Sender' : 'You'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{turn.timestampLabel}</span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium ${RISK_COLOR[turn.turn_risk]}`}
                        >
                          <TurnIcon className="w-3.5 h-3.5" aria-hidden={true} />
                          <span>{RISK_LABEL[turn.turn_risk]}</span>
                        </span>
                      </div>

                      <p className="text-sm text-slate-100 leading-relaxed">{turn.text}</p>

                      {turn.tactics.length > 0 && (
                        <div className="pt-2 border-t border-slate-800/80 text-xs text-slate-300 space-y-1">
                          <p>
                            <strong className="text-slate-100">Tactics in this turn:</strong>{' '}
                            {turn.tactics.join(' · ')}
                          </p>
                          {turn.requested_actions.length > 0 && (
                            <p>
                              <strong className="text-slate-100">Requested:</strong>{' '}
                              {turn.requested_actions.join(' · ')}
                            </p>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>

            <AnalysisResultView
              result={result}
              resultHeadingRef={resultHeadingRef}
              onCheckAnother={resetAll}
              onCopySuccess={() => onNotify('Conversation analysis copied', 'success')}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
