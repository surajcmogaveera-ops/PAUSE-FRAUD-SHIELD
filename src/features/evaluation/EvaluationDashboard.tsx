import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, BarChart3, Loader2, Play, Square } from 'lucide-react';
import type {
  BenchmarkCaseOutcome,
  EvaluationMetricsSummary,
} from '../../shared/types.ts';

interface DatasetPreviewItem {
  id: string;
  title: string;
  category: string;
  expectedBinary: 'SCAM' | 'SAFE';
  expectedRiskLevel: string;
}

export function EvaluationDashboard() {
  const [datasetPreview, setDatasetPreview] = useState<DatasetPreviewItem[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<{ completed: number; total: number }>({
    completed: 0,
    total: 0,
  });
  const [liveOutcomes, setLiveOutcomes] = useState<BenchmarkCaseOutcome[]>([]);
  const [summary, setSummary] = useState<EvaluationMetricsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'mismatches' | 'fallback'>('all');

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch('/api/evaluate/dataset')
      .then((res) => res.json())
      .then((data: { totalCases?: number; cases?: DatasetPreviewItem[] }) => {
        if (!mounted || !Array.isArray(data.cases)) return;
        setDatasetPreview(data.cases);
        setProgress({ completed: 0, total: data.cases.length });
      })
      .catch(() => {
        // Non-fatal
      });

    return () => {
      mounted = false;
      abortRef.current?.abort();
    };
  }, []);

  const stopBenchmark = () => {
    abortRef.current?.abort();
  };

  const runLiveBenchmark = async () => {
    if (isRunning) return;
    setError(null);
    setSummary(null);
    setLiveOutcomes([]);
    setProgress({ completed: 0, total: datasetPreview.length || 14 });
    setIsRunning(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch('/api/evaluate/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
      });

      if (!response.ok) {
        const errPayload: unknown = await response.json().catch(() => null);
        const msg =
          errPayload &&
          typeof errPayload === 'object' &&
          'error' in errPayload &&
          typeof (errPayload as { error?: unknown }).error === 'string'
            ? (errPayload as { error: string }).error
            : 'Unable to start live benchmark run.';
        setError(msg);
        return;
      }

      if (!response.body) {
        setError('Streaming benchmark output was not supported by this browser.');
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newlineIdx = buffer.indexOf('\n');
        while (newlineIdx !== -1) {
          const line = buffer.slice(0, newlineIdx).trim();
          buffer = buffer.slice(newlineIdx + 1);
          if (line) {
            const event = JSON.parse(line) as
              | {
                  type: 'progress';
                  outcome: BenchmarkCaseOutcome;
                  completed: number;
                  total: number;
                }
              | { type: 'summary'; summary: EvaluationMetricsSummary }
              | { type: 'error'; error: string };

            if (event.type === 'progress') {
              setLiveOutcomes((prev) => [...prev, event.outcome]);
              setProgress({ completed: event.completed, total: event.total });
            } else if (event.type === 'summary') {
              setSummary(event.summary);
            } else if (event.type === 'error') {
              setError(event.error);
            }
          }
          newlineIdx = buffer.indexOf('\n');
        }
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError('Benchmark run failed or lost connection.');
      }
    } finally {
      abortRef.current = null;
      setIsRunning(false);
    }
  };

  const displayedOutcomes = liveOutcomes.filter((item) => {
    if (filterMode === 'mismatches') return !item.correctBinary;
    if (filterMode === 'fallback') return item.usedFallback || item.aiFailed;
    return true;
  });

  const pct = (val: number) => `${(val * 100).toFixed(1)}%`;

  return (
    <div className="space-y-6">
      <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[#00D4FF]/25">
          <div>
            <span className="text-xs font-semibold tracking-wider text-[#38E8FF]">
              SYSTEM 6 · AI EVALUATION &amp; RELIABILITY ENGINE
            </span>
            <h1 className="mt-1 text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              Live Benchmark &amp; Reliability Dashboard
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              Evaluates PAUSE across {datasetPreview.length || 14} labeled synthetic scam, UPI, prompt-injection, OCR, and benign false-alarm cases using live Gemini analysis + deterministic safety overrides.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {isRunning ? (
              <button
                type="button"
                onClick={stopBenchmark}
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold whitespace-nowrap"
              >
                <Square className="w-4 h-4" aria-hidden="true" />
                <span>Stop benchmark</span>
              </button>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={runLiveBenchmark}
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] text-slate-950 text-sm font-semibold shadow-sm shadow-black/25 whitespace-nowrap"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Run live Gemini benchmark</span>
              </motion.button>
            )}
          </div>
        </div>

        {/* Live Progress */}
        {(isRunning || liveOutcomes.length > 0) && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="inline-flex items-center gap-2 text-slate-200 font-medium">
                {isRunning && <Loader2 className="w-4 h-4 text-[#39FF14] animate-spin" aria-hidden="true" />}
                <span>
                  {isRunning
                    ? 'Running live benchmark cases...'
                    : summary?.cancelled
                      ? 'Benchmark stopped early'
                      : 'Live benchmark run complete'}
                </span>
              </span>
              <span className="font-mono-tabular text-[#38E8FF]">
                {progress.completed} / {progress.total} cases
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#00D4FF] to-[#39FF14] transition-all duration-300"
                style={{
                  width: `${
                    progress.total > 0
                      ? Math.round((progress.completed / progress.total) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl bg-red-950/60 border border-[#FF2A5F]/55 px-4 py-3 text-sm text-red-100"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Metrics Summary */}
        {summary && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4">
                <span className="text-xs text-slate-400">Precision</span>
                <p className="mt-1 font-mono-tabular text-2xl font-semibold text-[#5BFF7F]">
                  {pct(summary.precision)}
                </p>
              </div>
              <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4">
                <span className="text-xs text-slate-400">Recall</span>
                <p className="mt-1 font-mono-tabular text-2xl font-semibold text-[#38E8FF]">
                  {pct(summary.recall)}
                </p>
              </div>
              <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4">
                <span className="text-xs text-slate-400">F1 Score</span>
                <p className="mt-1 font-mono-tabular text-2xl font-semibold text-[#39FF14]">
                  {pct(summary.f1Score)}
                </p>
              </div>
              <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4">
                <span className="text-xs text-slate-400">Avg Latency</span>
                <p className="mt-1 font-mono-tabular text-2xl font-semibold text-white">
                  {summary.avgLatencyMs} ms
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4">
                <span className="text-xs text-slate-400">False-Positive Rate</span>
                <p className="mt-1 font-mono-tabular text-lg font-semibold text-amber-200">
                  {pct(summary.falsePositiveRate)}
                </p>
              </div>
              <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4">
                <span className="text-xs text-slate-400">False-Negative Rate</span>
                <p className="mt-1 font-mono-tabular text-lg font-semibold text-red-200">
                  {pct(summary.falseNegativeRate)}
                </p>
              </div>
              <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4">
                <span className="text-xs text-slate-400">AI Failure Rate</span>
                <p className="mt-1 font-mono-tabular text-lg font-semibold text-slate-200">
                  {pct(summary.aiFailureRate)} ({summary.aiFailureCount}/{summary.completedCases})
                </p>
              </div>
              <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4">
                <span className="text-xs text-slate-400">Fallback Frequency</span>
                <p className="mt-1 font-mono-tabular text-lg font-semibold text-slate-200">
                  {pct(summary.fallbackFrequency)} ({summary.fallbackCount})
                </p>
              </div>
            </div>

            {/* Confusion Matrix */}
            <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4">
              <h2 className="text-sm font-semibold text-white mb-3">
                Confusion Matrix (TP / FP / TN / FN)
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm font-mono-tabular">
                <div className="rounded-lg bg-emerald-950/35/70 border border-[#39FF14]/45 p-3">
                  <span className="block text-xs text-[#5BFF7F]">True Positives</span>
                  <span className="text-xl font-semibold text-white">{summary.tp}</span>
                </div>
                <div className="rounded-lg bg-amber-950/30 border border-amber-400/30 p-3">
                  <span className="block text-xs text-amber-200">False Positives</span>
                  <span className="text-xl font-semibold text-white">{summary.fp}</span>
                </div>
                <div className="rounded-lg bg-[#04182E]/70 border border-[#00D4FF]/25 p-3">
                  <span className="block text-xs text-[#38E8FF]">True Negatives</span>
                  <span className="text-xl font-semibold text-white">{summary.tn}</span>
                </div>
                <div className="rounded-lg bg-red-950/30 border border-red-400/30 p-3">
                  <span className="block text-xs text-red-200">False Negatives</span>
                  <span className="text-xl font-semibold text-white">{summary.fn}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Per-case Outcomes Table OR Ready Dataset Preview */}
        {liveOutcomes.length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-white">Case-by-case results</h2>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    ['all', 'All'],
                    ['mismatches', 'Mismatches'],
                    ['fallback', 'Fallback used'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilterMode(key)}
                    aria-pressed={filterMode === key}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                      filterMode === key
                        ? 'bg-gradient-to-r from-[#00D4FF]/15 to-[#39FF14]/15 border-[#00D4FF]/65 text-white'
                        : 'bg-[#060C18] border-[#00D4FF]/25 text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#00D4FF]/25">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#060C18] text-[#38E8FF] border-b border-[#00D4FF]/25">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Case</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Expected</th>
                    <th className="px-4 py-3 font-semibold">Predicted</th>
                    <th className="px-4 py-3 font-semibold">Source</th>
                    <th className="px-4 py-3 font-semibold text-right">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#00D4FF]/15 bg-[#060C18]">
                  {displayedOutcomes.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-900/70">
                      <td className="px-4 py-3 text-slate-100 font-medium">{row.title}</td>
                      <td className="px-4 py-3 text-slate-300">{row.category}</td>
                      <td className="px-4 py-3 text-slate-300">{row.expectedBinary}</td>
                      <td
                        className={`px-4 py-3 font-semibold ${
                          row.correctBinary ? 'text-[#5BFF7F]' : 'text-[#FF5C8A]'
                        }`}
                      >
                        {row.predictedRiskLevel}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {row.analysisSource === 'ai_and_safety_checks' ? 'Live AI + Rules' : 'Fallback'}
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-right text-slate-300">
                        {row.latencyMs} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <BarChart3 className="w-4 h-4 text-[#39FF14]" aria-hidden="true" />
              <span>Benchmark suite ready ({datasetPreview.length} synthetic cases)</span>
            </div>
            <p className="text-sm text-slate-300">
              Click <strong>Run live Gemini benchmark</strong> to evaluate every case live and view Precision, Recall, F1, latency, and fallback rates.
            </p>
          </div>
        )}

        {/* Honest Benchmark Limitations */}
        <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4 text-xs sm:text-sm text-slate-300 space-y-1">
          <p className="font-semibold text-white">Evaluation boundaries</p>
          <p>
            Scores measure performance on synthetic benchmark cases only. They never guarantee 100% real-world accuracy, and live AI failures are always reported transparently.
          </p>
        </div>
      </section>
    </div>
  );
}
