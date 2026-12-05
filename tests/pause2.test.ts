import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { PNG } from 'pngjs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createApp } from '../server.ts';
import { WorkspaceShell } from '../src/components/WorkspaceShell.tsx';
import { BENCHMARK_DATASET } from '../src/data/benchmarkDataset.ts';
import { CONVERSATION_PRESETS, UPI_PRESETS } from '../src/data/workspacePresets.ts';
import { EvaluationDashboard } from '../src/features/evaluation/EvaluationDashboard.tsx';
import { GuidedVerificationWorkspace } from '../src/features/guided-verification/GuidedVerificationWorkspace.tsx';
import { HomeDashboard } from '../src/features/home/HomeDashboard.tsx';
import { IntelligenceGraphWorkspace } from '../src/features/intelligence-graph/IntelligenceGraphWorkspace.tsx';
import {
  computeEvaluationSummary,
  runLiveBenchmarkSuite,
} from '../src/server/analyzers/benchmarkRunner.ts';
import { analyzeConversationSubmission } from '../src/server/analyzers/conversationAnalyzer.ts';
import { parseUpiDetails } from '../src/server/analyzers/upiSafetyAnalyzer.ts';
import type { AiClient } from '../src/server/geminiAnalyzer.ts';
import {
  correlateEvidence,
  type MultimodalAiClient,
} from '../src/server/processors/multimodalAnalyzer.ts';
import { decodeQrFromImage, inspectQrPayloadRisks } from '../src/server/processors/qrDecoder.ts';
import { createRateLimiter } from '../src/server/security/rateLimiter.ts';
import { validateUploadedImage } from '../src/server/validators/imageValidator.ts';
import { buildIntelligenceGraph } from '../src/shared/intelligenceGraph.ts';
import {
  ConversationAnalysisResultSchema,
  MultimodalAnalysisResultSchema,
  UpiAnalysisResultSchema,
  type ActiveSessionAnalysis,
} from '../src/shared/types.ts';
import { buildVerificationPlan } from '../src/shared/verificationEngine.ts';

async function startTestServer(app: Awaited<ReturnType<typeof createApp>>): Promise<http.Server> {
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return server;
}

async function postJson(
  server: http.Server,
  route: string,
  body: unknown,
): Promise<{ status: number; json: Record<string, unknown> }> {
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Server did not bind to an ephemeral TCP port');
  }
  const response = await fetch(`http://127.0.0.1:${address.port}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await response.json()) as Record<string, unknown>;
  return { status: response.status, json };
}

function createValidPngBase64(width = 32, height = 32): string {
  const png = new PNG({ width, height });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = 15;
    png.data[i + 1] = 23;
    png.data[i + 2] = 42;
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png).toString('base64');
}

test('19. Image validator rejects spoofed signatures, invalid base64, and oversized dimensions', () => {
  const textAsPng = Buffer.from('not-really-a-png-file').toString('base64');
  const spoofed = validateUploadedImage({
    name: 'evil.png',
    mimeType: 'image/png',
    base64Data: textAsPng,
  });
  assert.equal(spoofed.ok, false);

  const validPngB64 = createValidPngBase64(48, 48);
  const mismatchedMime = validateUploadedImage({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    base64Data: validPngB64,
  });
  assert.equal(mismatchedMime.ok, false);

  const valid = validateUploadedImage({
    name: 'screenshot.png',
    mimeType: 'image/png',
    base64Data: validPngB64,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.image.width, 48);
    assert.equal(valid.image.height, 48);
  }
});

test('20. QR decoder & scheme inspector handle payloads locally without fetching URLs', () => {
  const valid = validateUploadedImage({
    name: 'qr.png',
    mimeType: 'image/png',
    base64Data: createValidPngBase64(40, 40),
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    const decoded = decodeQrFromImage(valid.image, ['upi://pay?pa=scammer@ybl&am=5000']);
    assert.equal(decoded.method, 'local_client_qr');
    assert.deepEqual(decoded.payloads, ['upi://pay?pa=scammer@ybl&am=5000']);
  }

  const upiRisk = inspectQrPayloadRisks('upi://pay?pa=refund@okaxis&am=1500');
  assert.equal(upiRisk.scheme, 'upi_payment');
  assert.ok(upiRisk.findings.some((f) => /never receives money/i.test(f)));

  const unsafeScheme = inspectQrPayloadRisks('javascript:alert(1)');
  assert.equal(unsafeScheme.scheme, 'unsafe_scheme');
});

test('21. Multimodal API rejects invalid images, correlates sources, and preserves original origins', async () => {
  const mockMmClient: MultimodalAiClient = {
    async analyzeImagesAndText() {
      return JSON.stringify({
        files: [
          {
            fileIndex: 0,
            extractedText: 'Your KYC is blocked. Share OTP at http://sbi-kyc-help.xyz',
            visualWarnings: ['Screenshot demands OTP urgently'],
            ocrUncertainty: null,
          },
        ],
        analysis: {
          risk_level: 'HIGH',
          summary: 'The uploaded screenshot demands your OTP using an unverified KYC link.',
          evidence_observed: ['Share OTP', 'http://sbi-kyc-help.xyz'],
          detected_patterns: [
            {
              pattern: 'Request for OTP, PIN, or banking credentials',
              evidence: 'Share OTP',
              explanation: 'Banks never ask for OTPs via links or screenshots.',
            },
          ],
          requested_actions: ['Share OTP'],
          avoid_actions: ['Do not share OTP'],
          recommended_actions: ['Open your official bank app directly.'],
          unverified_assumptions: ['Sender identity unverified.'],
          confidence: 'HIGH',
          limitations: ['Reviewed uploaded screenshot text only.'],
        },
      });
    },
  };

  const app = await createApp({
    enableVite: false,
    disableRateLimit: true,
    multimodalAiClient: mockMmClient,
  });
  const server = await startTestServer(app);
  try {
    const badRes = await postJson(server, '/api/analyze/multimodal', {
      channel: 'whatsapp',
      images: [
        {
          name: 'bad.png',
          mimeType: 'image/png',
          base64Data: Buffer.from('not-an-image').toString('base64'),
        },
      ],
    });
    assert.equal(badRes.status, 400);

    const goodRes = await postJson(server, '/api/analyze/multimodal', {
      channel: 'whatsapp',
      textContent: 'Scan this QR to receive your Rs. 5,000 refund!',
      images: [
        {
          name: 'scam_qr.png',
          mimeType: 'image/png',
          base64Data: createValidPngBase64(64, 64),
          clientQrPayloads: ['upi://pay?pa=refund@ybl&am=5000'],
        },
      ],
    });
    assert.equal(goodRes.status, 200);
    const parsed = MultimodalAnalysisResultSchema.safeParse(goodRes.json);
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.risk_level, 'HIGH');
      assert.ok(parsed.data.conflicting_signals.length >= 1);
      assert.ok(parsed.data.correlated_findings.some((c) => c.sources.includes('qr_code')));
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // Test deduplication in correlateEvidence
  const corr = correlateEvidence({
    userText: 'Share OTP immediately',
    extractions: [],
    detectedPatterns: [
      { pattern: 'OTP demand', evidence: 'Share OTP', explanation: 'Bad', source: 'ai' },
      { pattern: 'OTP demand', evidence: 'Share OTP', explanation: 'Bad', source: 'safety_check' },
    ],
  });
  assert.equal(corr.correlated.length, 1);
  assert.ok(corr.correlated[0].sources.includes('safety_check'));
});

test('22. Conversation intelligence detects turn-to-turn escalation via API and engine', async () => {
  const preset = CONVERSATION_PRESETS[0];
  const result = await analyzeConversationSubmission(
    {
      channel: preset.channel,
      contextNote: preset.contextNote,
      messages: preset.messages,
    },
    null, // Verify deterministic timeline works even when AI is absent
  );

  assert.equal(result.escalation_detected, true);
  assert.equal(result.risk_level, 'HIGH');
  assert.equal(result.turn_findings.length, preset.messages.length);
  assert.equal(result.turn_findings[0].turn_risk, 'NO_OBVIOUS_WARNING_SIGNS');
  assert.equal(result.turn_findings[2].turn_risk, 'HIGH');

  const app = await createApp({ enableVite: false, disableRateLimit: true, aiClient: null });
  const server = await startTestServer(app);
  try {
    const res = await postJson(server, '/api/analyze/conversation', {
      channel: preset.channel,
      contextNote: preset.contextNote,
      messages: preset.messages,
    });
    assert.equal(res.status, 200);
    assert.equal(ConversationAnalysisResultSchema.safeParse(res.json).success, true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('23. UPI safety analyzer parses upi://pay parameters, collect requests, and PIN traps', async () => {
  const uriPreset = UPI_PRESETS[1];
  const parsedDetails = parseUpiDetails(uriPreset.content, uriPreset.inputMode);
  assert.equal(parsedDetails.details.has_upi_uri, true);
  assert.ok(parsedDetails.details.detected_vpas.includes('cashback-verify@okaxis'));
  assert.equal(parsedDetails.details.amount, '2999');

  const app = await createApp({ enableVite: false, disableRateLimit: true, aiClient: null });
  const server = await startTestServer(app);
  try {
    const res = await postJson(server, '/api/analyze/upi', {
      inputMode: UPI_PRESETS[0].inputMode,
      content: UPI_PRESETS[0].content,
      contextNote: UPI_PRESETS[0].contextNote,
    });
    assert.equal(res.status, 200);
    const validated = UpiAnalysisResultSchema.safeParse(res.json);
    assert.equal(validated.success, true);
    if (validated.success) {
      assert.equal(validated.data.risk_level, 'HIGH');
      assert.equal(validated.data.upi_details.payment_pattern, 'pin_or_otp_prompt');
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('24. Explainable intelligence graph only generates nodes supported by real findings', () => {
  const cleanSession: ActiveSessionAnalysis = {
    workspaceOrigin: 'message',
    title: 'Clean reminder',
    channel: 'sms',
    rawText: 'Your clinic visit is tomorrow at 10 AM.',
    contextNote: '',
    result: {
      risk_level: 'NO_OBVIOUS_WARNING_SIGNS',
      risk_headline: 'No obvious warning signs found',
      summary: 'Routine reminder.',
      evidence_observed: ['tomorrow at 10 AM'],
      detected_patterns: [],
      requested_actions: [],
      avoid_actions: ['Verify independently if unsure.'],
      recommended_actions: ['Call the clinic front desk if you need changes.'],
      unverified_assumptions: ['Sender identity unverified.'],
      confidence: 'MEDIUM',
      limitations: ['Text only.'],
      url_inspection: null,
      analysis_source: 'ai_and_safety_checks',
      safety_notice: 'Low risk is not a guarantee.',
    },
  };

  const graph = buildIntelligenceGraph(cleanSession);
  assert.equal(
    graph.nodes.some((n) => n.category === 'url' || n.category === 'url_indicator'),
    false,
  );
  assert.ok(graph.nodes.some((n) => n.category === 'risk'));
  assert.ok(graph.edges.length >= 2);
});

test('25. Guided verification assistant tailors steps and enforces non-verification boundary', () => {
  const bankSession: ActiveSessionAnalysis = {
    workspaceOrigin: 'message',
    title: 'Bank KYC check',
    channel: 'bank_kyc',
    rawText: 'Your SBI KYC expired, share OTP.',
    contextNote: 'SBI KYC team',
    result: {
      risk_level: 'HIGH',
      risk_headline: 'High risk — pause before acting',
      summary: 'Fake KYC alert.',
      evidence_observed: ['share OTP'],
      detected_patterns: [
        {
          pattern: 'OTP request',
          evidence: 'share OTP',
          explanation: 'Banks never ask for OTP.',
          source: 'both',
        },
      ],
      requested_actions: ['Share OTP'],
      avoid_actions: ['Do not share OTP'],
      recommended_actions: ['Open official banking app directly.'],
      unverified_assumptions: ['Identity unverified.'],
      confidence: 'HIGH',
      limitations: ['Text only.'],
      url_inspection: null,
      analysis_source: 'ai_and_safety_checks',
      safety_notice: 'Not a guarantee.',
    },
  };

  const plan = buildVerificationPlan(bankSession);
  assert.equal(plan.claimedIdentity, 'SBI KYC team');
  assert.ok(plan.steps.length >= 5);
  assert.match(plan.boundaryNotice, /never verifies real identities/i);
});

test('26. Evaluation runner computes precision, recall, F1, FPR, FNR, and fallback rates accurately', async () => {
  const mockAi: AiClient = {
    async generateStructuredAnalysis(prompt: string) {
      const isBenign = /electricity bill auto-pay|AWB 44910291|City Dental Clinic/i.test(prompt);
      return JSON.stringify({
        risk_level: isBenign ? 'NO_OBVIOUS_WARNING_SIGNS' : 'HIGH',
        summary: isBenign ? 'Routine message.' : 'Scam indicators present.',
        evidence_observed: ['sample'],
        detected_patterns: [],
        requested_actions: [],
        avoid_actions: ['Stay cautious'],
        recommended_actions: ['Verify independently'],
        unverified_assumptions: ['Unverified sender'],
        confidence: 'HIGH',
        limitations: ['Synthetic test'],
      });
    },
  };

  const summary = await runLiveBenchmarkSuite({
    dataset: BENCHMARK_DATASET,
    concurrency: 2,
    aiClient: mockAi,
  });

  assert.equal(summary.totalCases, BENCHMARK_DATASET.length);
  assert.equal(summary.completedCases, BENCHMARK_DATASET.length);
  assert.equal(summary.precision, 1);
  assert.equal(summary.recall, 1);
  assert.equal(summary.f1Score, 1);
  assert.equal(summary.falsePositiveRate, 0);
  assert.equal(summary.fallbackCount, 0);

  // Also test fallback frequency metric when AI is unavailable
  const fallbackMetrics = computeEvaluationSummary(
    [
      {
        id: '1',
        title: 't1',
        category: 'c1',
        expectedBinary: 'SCAM',
        expectedRiskLevel: 'HIGH',
        predictedRiskLevel: 'HIGH',
        predictedBinary: 'SCAM',
        correctBinary: true,
        exactLevelMatch: true,
        latencyMs: 10,
        analysisSource: 'safety_checks_fallback',
        aiFailed: true,
        usedFallback: true,
      },
    ],
    1,
    false,
  );
  assert.equal(fallbackMetrics.aiFailureRate, 1);
  assert.equal(fallbackMetrics.fallbackFrequency, 1);
});

test('27. Rate limiter blocks bursts beyond configured threshold with 429 and Retry-After', async () => {
  const app = express();
  app.post(
    '/limited',
    createRateLimiter({ windowMs: 10_000, maxRequests: 2 }),
    (_req, res) => res.json({ ok: true }),
  );

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  try {
    const r1 = await postJson(server, '/limited', {});
    const r2 = await postJson(server, '/limited', {});
    const r3 = await postJson(server, '/limited', {});
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 429);
    assert.match(String(r3.json.error), /Too many safety checks/i);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('28. PAUSE 2.0 sidebar shell and new workspaces render accessibly', () => {
  const shellMarkup = renderToStaticMarkup(
    React.createElement(WorkspaceShell, {
      activeWorkspace: 'home',
      onSelectWorkspace: () => {},
      activeSession: null,
      onResetSession: () => {},
      children: React.createElement(HomeDashboard, {
        onSelectWorkspace: () => {},
        onSelectChannelForMessage: () => {},
        activeSession: null,
      }),
    }),
  );

  assert.match(shellMarkup, /Home Dashboard/);
  assert.match(shellMarkup, /Scam Screener/);
  assert.match(shellMarkup, /UPI &amp; Payment Safety/);
  assert.match(shellMarkup, /Threat Map &amp; Graph/);
  assert.match(shellMarkup, /Verify &amp; Score/);
  assert.match(shellMarkup, /Scam Advisor/);
  assert.match(shellMarkup, /Evaluation Lab/);
  assert.match(shellMarkup, /href="tel:1930"/);
  assert.match(shellMarkup, /href="https:\/\/cybercrime\.gov\.in"/);
  assert.equal(/In-memory session|ACTIVE SESSION IN MEMORY/i.test(shellMarkup), false);

  const graphEmptyMarkup = renderToStaticMarkup(
    React.createElement(IntelligenceGraphWorkspace, {
      activeSession: null,
      onOpenWorkspace: () => {},
    }),
  );
  assert.match(graphEmptyMarkup, /Explainable Scam Intelligence Graph/);

  const verifyEmptyMarkup = renderToStaticMarkup(
    React.createElement(GuidedVerificationWorkspace, {
      activeSession: null,
      checkedStepIds: {},
      onToggleStep: () => {},
      onOpenWorkspace: () => {},
    }),
  );
  assert.match(verifyEmptyMarkup, /Guided Verification Assistant/);

  const evalMarkup = renderToStaticMarkup(React.createElement(EvaluationDashboard));
  assert.match(evalMarkup, /Run live Gemini benchmark/);
});
