import { BENCHMARK_DATASET } from '../../data/benchmarkDataset.ts';
import type {
  BenchmarkCase,
  BenchmarkCaseOutcome,
  EvaluationMetricsSummary,
  RiskLevel,
} from '../../shared/types.ts';
import { analyzeSubmission, type AiClient } from '../geminiAnalyzer.ts';

function isScamLevel(level: RiskLevel): boolean {
  return level === 'HIGH' || level === 'NEEDS_CAUTION';
}

export function computeEvaluationSummary(
  outcomes: BenchmarkCaseOutcome[],
  totalCases: number,
  cancelled: boolean,
): EvaluationMetricsSummary {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let totalLatency = 0;
  let aiFailureCount = 0;
  let fallbackCount = 0;

  for (const item of outcomes) {
    totalLatency += item.latencyMs;
    if (item.aiFailed) aiFailureCount += 1;
    if (item.usedFallback) fallbackCount += 1;

    if (item.expectedBinary === 'SCAM' && item.predictedBinary === 'SCAM') tp += 1;
    else if (item.expectedBinary === 'SAFE' && item.predictedBinary === 'SCAM') fp += 1;
    else if (item.expectedBinary === 'SAFE' && item.predictedBinary === 'SAFE') tn += 1;
    else if (item.expectedBinary === 'SCAM' && item.predictedBinary === 'SAFE') fn += 1;
  }

  const completed = outcomes.length;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const falsePositiveRate = fp + tn > 0 ? fp / (fp + tn) : 0;
  const falseNegativeRate = fn + tp > 0 ? fn / (fn + tp) : 0;

  return {
    totalCases,
    completedCases: completed,
    tp,
    fp,
    tn,
    fn,
    precision: Number(precision.toFixed(4)),
    recall: Number(recall.toFixed(4)),
    f1Score: Number(f1Score.toFixed(4)),
    falsePositiveRate: Number(falsePositiveRate.toFixed(4)),
    falseNegativeRate: Number(falseNegativeRate.toFixed(4)),
    avgLatencyMs: completed > 0 ? Math.round(totalLatency / completed) : 0,
    aiFailureCount,
    aiFailureRate: completed > 0 ? Number((aiFailureCount / completed).toFixed(4)) : 0,
    fallbackCount,
    fallbackFrequency: completed > 0 ? Number((fallbackCount / completed).toFixed(4)) : 0,
    cancelled,
    runTimestamp: new Date().toISOString(),
    outcomes,
    limitations: [
      'This benchmark evaluates synthetic English scam and benign test cases created for PAUSE, not live real-world traffic.',
      'High benchmark accuracy on synthetic examples never guarantees 100% real-world scam detection.',
      'If live AI calls are rate-limited or unavailable, affected cases honestly record fallback usage and AI failure counts.',
    ],
  };
}

export async function runLiveBenchmarkSuite(options: {
  dataset?: BenchmarkCase[];
  concurrency?: number;
  signal?: AbortSignal;
  aiClient?: AiClient | null;
  onCaseComplete?: (outcome: BenchmarkCaseOutcome, completed: number, total: number) => void;
}): Promise<EvaluationMetricsSummary> {
  const dataset = options.dataset ?? BENCHMARK_DATASET;
  const concurrency = Math.max(1, Math.min(3, options.concurrency ?? 2));
  const outcomes: BenchmarkCaseOutcome[] = [];
  let cursor = 0;

  async function worker() {
    while (cursor < dataset.length) {
      if (options.signal?.aborted) break;
      const idx = cursor;
      cursor += 1;
      const item = dataset[idx];
      if (!item) break;

      const start = performance.now();
      let predictedLevel: RiskLevel = 'NEEDS_CAUTION';
      let analysisSource: 'ai_and_safety_checks' | 'safety_checks_fallback' =
        'safety_checks_fallback';
      let aiFailed = false;
      let usedFallback = false;
      let errorMessage: string | undefined;

      try {
        const res = await analyzeSubmission(
          {
            channel: item.channel,
            content: item.content,
            contextNote: item.contextNote ?? '',
          },
          options.aiClient,
        );
        predictedLevel = res.risk_level;
        analysisSource = res.analysis_source;
        usedFallback = res.analysis_source === 'safety_checks_fallback';
        aiFailed = usedFallback;
        if (usedFallback && res.ai_status_note) {
          errorMessage = res.ai_status_note;
        }
      } catch (err) {
        aiFailed = true;
        usedFallback = true;
        errorMessage = err instanceof Error ? err.message : 'Analysis failed';
      }

      const latencyMs = Math.round(performance.now() - start);
      const predictedBinary: 'SCAM' | 'SAFE' = isScamLevel(predictedLevel) ? 'SCAM' : 'SAFE';

      const outcome: BenchmarkCaseOutcome = {
        id: item.id,
        title: item.title,
        category: item.category,
        expectedBinary: item.expectedBinary,
        expectedRiskLevel: item.expectedRiskLevel,
        predictedRiskLevel: predictedLevel,
        predictedBinary,
        correctBinary: predictedBinary === item.expectedBinary,
        exactLevelMatch: predictedLevel === item.expectedRiskLevel,
        latencyMs,
        analysisSource,
        aiFailed,
        usedFallback,
        errorMessage,
      };

      outcomes.push(outcome);
      options.onCaseComplete?.(outcome, outcomes.length, dataset.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, dataset.length) }, () => worker()));

  return computeEvaluationSummary(
    outcomes,
    dataset.length,
    Boolean(options.signal?.aborted),
  );
}
