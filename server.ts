import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { BENCHMARK_DATASET } from './src/data/benchmarkDataset.ts';
import { runLiveBenchmarkSuite } from './src/server/analyzers/benchmarkRunner.ts';
import { analyzeConversationSubmission } from './src/server/analyzers/conversationAnalyzer.ts';
import { evaluateWithDecisionModel } from './src/server/analyzers/decisionScorer.ts';
import {
  analyzeUploadedDocument,
  askUploadedDocumentQuestion,
  validateDocumentPayload,
} from './src/server/analyzers/documentAnalyzer.ts';
import { verifyClaimWithGoogleSearch } from './src/server/analyzers/searchVerifier.ts';
import { sendAdvisorChatMessage } from './src/server/analyzers/advisorChat.ts';
import { analyzeUpiPayment } from './src/server/analyzers/upiSafetyAnalyzer.ts';
import { formatGeminiRouteError } from './src/server/geminiClients.ts';
import { analyzeSubmission, type AiClient } from './src/server/geminiAnalyzer.ts';
import { attachLiveVoiceServer } from './src/server/liveVoiceBridge.ts';
import {
  analyzeMultimodalSubmission,
  type MultimodalAiClient,
} from './src/server/processors/multimodalAnalyzer.ts';
import { createRateLimiter } from './src/server/security/rateLimiter.ts';
import {
  AdvisorChatRequestSchema,
  AnalysisRequestSchema,
  ConversationRequestSchema,
  DecisionEvaluationRequestSchema,
  DocumentAnalysisRequestSchema,
  DocumentQuestionRequestSchema,
  MultimodalRequestSchema,
  SearchVerifyRequestSchema,
  UpiAnalysisRequestSchema,
} from './src/shared/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

export interface CreateAppOptions {
  aiClient?: AiClient | null;
  multimodalAiClient?: MultimodalAiClient | null;
  enableVite?: boolean;
  disableRateLimit?: boolean;
}

export async function createApp(options: CreateAppOptions = {}) {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  const useVite = options.enableVite ?? !isProd;

  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    next();
  });

  const standardJsonParser = express.json({ limit: '64kb' });
  const multimodalJsonParser = express.json({ limit: '20mb' });

  const analyzeRateLimit = options.disableRateLimit
    ? (_req: Request, _res: Response, next: () => void) => next()
    : createRateLimiter({ windowMs: 60_000, maxRequests: 30 });

  const benchmarkRateLimit = options.disableRateLimit
    ? (_req: Request, _res: Response, next: () => void) => next()
    : createRateLimiter({
        windowMs: 60_000,
        maxRequests: 6,
        message: 'Benchmark evaluation was run recently. Please wait a moment before starting another full live run.',
      });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Preserved Core Text Analysis Endpoint
  app.post('/api/analyze', standardJsonParser, analyzeRateLimit, async (req: Request, res: Response) => {
    const parsed = AnalysisRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? 'Please check your input and try again.';
      res.status(400).json({ error: firstIssue });
      return;
    }

    try {
      const result = await analyzeSubmission(parsed.data, options.aiClient);
      res.json(result);
    } catch {
      res.status(500).json({
        error:
          'Something went wrong while checking this message. Please pause, avoid clicking links or paying, and verify through an official channel.',
      });
    }
  });

  // System 1: Multi-Modal Screenshot + QR + Text Analysis
  app.post(
    '/api/analyze/multimodal',
    multimodalJsonParser,
    analyzeRateLimit,
    async (req: Request, res: Response) => {
      const parsed = MultimodalRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue =
          parsed.error.issues[0]?.message ?? 'Please provide text or valid PNG, JPEG, or WebP images.';
        res.status(400).json({ error: firstIssue });
        return;
      }

      try {
        const outcome = await analyzeMultimodalSubmission(parsed.data, options.multimodalAiClient);
        if (!outcome.ok) {
          res.status(400).json({ error: outcome.error });
          return;
        }
        res.json(outcome.result);
      } catch {
        res.status(500).json({
          error:
            'Could not complete multimodal review right now. Do not scan unknown QR codes or share OTPs.',
        });
      }
    },
  );

  // System 2: Chronological Conversation Intelligence
  app.post(
    '/api/analyze/conversation',
    standardJsonParser,
    analyzeRateLimit,
    async (req: Request, res: Response) => {
      const parsed = ConversationRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue =
          parsed.error.issues[0]?.message ?? 'Please provide at least one valid conversation message.';
        res.status(400).json({ error: firstIssue });
        return;
      }

      try {
        const result = await analyzeConversationSubmission(parsed.data, options.aiClient);
        res.json(result);
      } catch {
        res.status(500).json({
          error: 'Could not complete conversation review right now. Please pause before replying.',
        });
      }
    },
  );

  // System 3: Indian UPI & Payment Safety
  app.post(
    '/api/analyze/upi',
    standardJsonParser,
    analyzeRateLimit,
    async (req: Request, res: Response) => {
      const parsed = UpiAnalysisRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue =
          parsed.error.issues[0]?.message ?? 'Please paste a valid UPI message, link, or QR text.';
        res.status(400).json({ error: firstIssue });
        return;
      }

      try {
        const result = await analyzeUpiPayment(parsed.data, options.aiClient);
        res.json(result);
      } catch {
        res.status(500).json({
          error:
            'Could not complete UPI safety check right now. Never enter your UPI PIN to receive money.',
        });
      }
    },
  );

  // System 7: Calibrated Decisions API (gemini-decision-1)
  app.post(
    '/api/decisions/evaluate',
    standardJsonParser,
    analyzeRateLimit,
    async (req: Request, res: Response) => {
      const parsed = DecisionEvaluationRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Please paste text to score with Gemini Decision 1.',
        });
        return;
      }

      try {
        const outcome = await evaluateWithDecisionModel(parsed.data);
        res.json(outcome);
      } catch (err) {
        const formatted = formatGeminiRouteError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    },
  );

  // System 8: Document & File Threat Analyzer (gemini-4-hydrogen)
  app.post(
    '/api/documents/analyze',
    multimodalJsonParser,
    analyzeRateLimit,
    async (req: Request, res: Response) => {
      const parsed = DocumentAnalysisRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Please upload a valid PDF, DOCX, XLSX, or PPTX file.',
        });
        return;
      }

      const uploadCheck = validateDocumentPayload(parsed.data.mimeType, parsed.data.base64Data);
      if (!uploadCheck.ok) {
        res.status(400).json({ error: uploadCheck.error });
        return;
      }

      try {
        const outcome = await analyzeUploadedDocument(parsed.data);
        res.json(outcome);
      } catch (err) {
        const formatted = formatGeminiRouteError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    },
  );

  app.post(
    '/api/documents/ask',
    multimodalJsonParser,
    analyzeRateLimit,
    async (req: Request, res: Response) => {
      const parsed = DocumentQuestionRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Please provide a valid document question.',
        });
        return;
      }

      const uploadCheck = validateDocumentPayload(parsed.data.mimeType, parsed.data.base64Data);
      if (!uploadCheck.ok) {
        res.status(400).json({ error: uploadCheck.error });
        return;
      }

      try {
        const outcome = await askUploadedDocumentQuestion(parsed.data);
        res.json(outcome);
      } catch (err) {
        const formatted = formatGeminiRouteError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    },
  );

  // System 9: Google Search Grounded Threat Verification
  app.post(
    '/api/search/verify',
    standardJsonParser,
    analyzeRateLimit,
    async (req: Request, res: Response) => {
      const parsed = SearchVerifyRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Please enter a valid query to verify.',
        });
        return;
      }

      try {
        const outcome = await verifyClaimWithGoogleSearch(parsed.data);
        res.json(outcome);
      } catch (err) {
        const formatted = formatGeminiRouteError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    },
  );

  // System 10: Multi-Turn Scam Advisor Chatbot
  app.post(
    '/api/advisor/chat',
    standardJsonParser,
    analyzeRateLimit,
    async (req: Request, res: Response) => {
      const parsed = AdvisorChatRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Please enter a valid advisor question.',
        });
        return;
      }

      try {
        const outcome = await sendAdvisorChatMessage(parsed.data);
        res.json(outcome);
      } catch (err) {
        const formatted = formatGeminiRouteError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    },
  );

  // System 6: Evaluation Benchmark Dataset Metadata & Live Runner
  app.get('/api/evaluate/dataset', (_req: Request, res: Response) => {
    res.json({
      totalCases: BENCHMARK_DATASET.length,
      cases: BENCHMARK_DATASET.map((c) => ({
        id: c.id,
        title: c.title,
        category: c.category,
        channel: c.channel,
        expectedBinary: c.expectedBinary,
        expectedRiskLevel: c.expectedRiskLevel,
        isPromptInjection: Boolean(c.isPromptInjection),
        isMultimodalText: Boolean(c.isMultimodalText),
      })),
    });
  });

  app.post(
    '/api/evaluate/run',
    standardJsonParser,
    benchmarkRateLimit,
    async (req: Request, res: Response) => {
      const abortController = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) {
          abortController.abort();
        }
      });

      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');

      try {
        const summary = await runLiveBenchmarkSuite({
          concurrency: 2,
          signal: abortController.signal,
          aiClient: options.aiClient,
          onCaseComplete(outcome, completed, total) {
            if (!res.writableEnded) {
              res.write(
                `${JSON.stringify({ type: 'progress', outcome, completed, total })}\n`,
              );
            }
          },
        });

        if (!res.writableEnded) {
          res.write(`${JSON.stringify({ type: 'summary', summary })}\n`);
          res.end();
        }
      } catch {
        if (!res.writableEnded) {
          res.write(
            `${JSON.stringify({ type: 'error', error: 'Evaluation run failed unexpectedly.' })}\n`,
          );
          res.end();
        }
      }
    },
  );

  app.use((err: unknown, _req: Request, res: Response, next: (error?: unknown) => void) => {
    if (res.headersSent) {
      next(err);
      return;
    }

    const status =
      typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number'
        ? err.status
        : 500;
    const message =
      status === 413
        ? 'Request body exceeds the allowed size limit.'
        : status === 400
          ? 'Request body contains malformed JSON.'
          : 'Request could not be processed.';
    res.status(status).json({ error: message });
  });

  if (useVite) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

const isMainEntry =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainEntry) {
  createApp()
    .then((app) => {
      const httpServer = app.listen(PORT, '0.0.0.0', () => {
        console.log(`PAUSE server listening on http://0.0.0.0:${PORT}`);
      });
      attachLiveVoiceServer(httpServer);
    })
    .catch((err) => {
      console.error('Failed to start PAUSE server:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
