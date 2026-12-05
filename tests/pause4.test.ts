import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { PNG } from 'pngjs';
import { createApp } from '../server.ts';
import { resolveSidebarWorkspaceId, WORKSPACE_NAV_ITEMS } from '../src/components/WorkspaceShell.tsx';
import { BENCHMARK_DATASET } from '../src/data/benchmarkDataset.ts';
import { analyzeConversationSubmission } from '../src/server/analyzers/conversationAnalyzer.ts';
import { evaluateWithDecisionModel, type DecisionAiClient } from '../src/server/analyzers/decisionScorer.ts';
import { parseDocumentAnalysisOutput } from '../src/server/analyzers/documentAnalyzer.ts';
import { parseUpiDetails } from '../src/server/analyzers/upiSafetyAnalyzer.ts';
import type { AiClient } from '../src/server/geminiAnalyzer.ts';
import { correlateEvidence } from '../src/server/processors/multimodalAnalyzer.ts';
import { decodeQrFromImage, inspectQrPayloadRisks } from '../src/server/processors/qrDecoder.ts';
import { validateUploadedImage } from '../src/server/validators/imageValidator.ts';
import { buildIntelligenceGraph } from '../src/shared/intelligenceGraph.ts';
import { buildVerificationPlan } from '../src/shared/verificationEngine.ts';
import {
  AdvisorChatRequestSchema,
  AnalysisRequestSchema,
  ConversationRequestSchema,
  ConversationAnalysisResultSchema,
  DecisionEvaluationRequestSchema,
  DocumentAnalysisRequestSchema,
  DocumentQuestionRequestSchema,
  MultimodalAnalysisResultSchema,
  MultimodalRequestSchema,
  ScamAnalysisResultSchema,
  SearchVerifyRequestSchema,
  UpiAnalysisRequestSchema,
  UpiAnalysisResultSchema,
  type ActiveSessionAnalysis,
} from '../src/shared/types.ts';
import { inspectUrls, runDeterministicChecks } from '../src/server/safetyEngine.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function startTestServer(options: Parameters<typeof createApp>[0] = {}): Promise<http.Server> {
  const app = await createApp({ enableVite: false, ...options });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return server;
}

async function closeTestServer(server: http.Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

function serverUrl(server: http.Server, route: string): string {
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Test server did not bind to an ephemeral TCP port');
  }
  return `http://127.0.0.1:${address.port}${route}`;
}

async function postJson(server: http.Server, route: string, body: unknown): Promise<Response> {
  return fetch(serverUrl(server, route), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function modelJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    risk_level: 'NO_OBVIOUS_WARNING_SIGNS',
    summary: 'No clear warning signs appear in this routine reminder.',
    evidence_observed: [],
    detected_patterns: [],
    requested_actions: [],
    avoid_actions: [],
    recommended_actions: ['Check the official app if you need confirmation.'],
    unverified_assumptions: ['The sender identity was not independently checked.'],
    confidence: 'LOW',
    limitations: ['Text alone cannot verify who sent this.'],
    ...overrides,
  });
}

const benignAi: AiClient = {
  async generateStructuredAnalysis() {
    return modelJson();
  },
};

function tinyPngBase64(): string {
  const png = new PNG({ width: 16, height: 16 });
  for (let offset = 0; offset < png.data.length; offset += 4) {
    png.data[offset] = 255;
    png.data[offset + 1] = 255;
    png.data[offset + 2] = 255;
    png.data[offset + 3] = 255;
  }
  return PNG.sync.write(png).toString('base64');
}

test('shared request schemas accept valid routine inputs and reject missing, mistyped, and boundary violations', () => {
  assert.equal(AnalysisRequestSchema.safeParse({ channel: 'sms', content: 'Appointment at 3 pm' }).success, true);
  assert.equal(AnalysisRequestSchema.safeParse({ channel: 'sms', content: 42 }).success, false);
  assert.equal(MultimodalRequestSchema.safeParse({ textContent: 'Routine reminder' }).success, true);
  assert.equal(MultimodalRequestSchema.safeParse({ textContent: '', images: [] }).success, false);
  assert.equal(ConversationRequestSchema.safeParse({ messages: [{ id: '1', sender: 'user', text: 'Thanks' }] }).success, true);
  assert.equal(ConversationRequestSchema.safeParse({ messages: [{ id: '1', sender: 'other', text: '' }] }).success, false);
  assert.equal(UpiAnalysisRequestSchema.safeParse({ content: 'Lunch at 1 pm' }).success, true);
  assert.equal(UpiAnalysisRequestSchema.safeParse({ content: '  ' }).success, false);
  assert.equal(DecisionEvaluationRequestSchema.safeParse({ content: 'Routine message' }).success, true);
  assert.equal(DocumentAnalysisRequestSchema.safeParse({ fileName: 'notice.pdf', mimeType: 'application/pdf', base64Data: 'JVBERi0=' }).success, true);
  assert.equal(DocumentQuestionRequestSchema.safeParse({ fileName: 'notice.pdf', mimeType: 'application/pdf', base64Data: 'JVBERi0=', question: '  ' }).success, false);
  assert.equal(SearchVerifyRequestSchema.safeParse({ query: 'ab' }).success, false);
  assert.equal(AdvisorChatRequestSchema.safeParse({ message: 'Could this be a scam?' }).success, true);
});

test('URL inspection distinguishes absent links, ordinary official links, and suspicious URL traits', () => {
  assert.equal(inspectUrls('Call the number printed on your card. Please do not share your PIN.'), null);

  const official = inspectUrls('Visit https://www.rbi.org.in for general information.');
  assert.ok(official);
  assert.deepEqual(official.findings, [
    'No obvious structural red flags were seen in the link text itself, though an unfamiliar domain can still be unsafe.',
  ]);

  const suspicious = inspectUrls('Urgent: https://sbi.verify-account.xyz/claim');
  assert.ok(suspicious);
  assert.ok(suspicious.findings.some((finding) => /well-known organization/i.test(finding)));
  assert.ok(suspicious.findings.some((finding) => /\.xyz/i.test(finding)));
});

test('deterministic checks flag a direct credential request but do not flag a safety reminder', () => {
  const defensive = 'Your bank will never ask you to share your OTP or PIN.';
  assert.deepEqual(runDeterministicChecks(defensive, inspectUrls(defensive)), []);

  const request = 'Enter your UPI PIN now to receive this refund.';
  const findings = runDeterministicChecks(request, inspectUrls(request));
  assert.ok(findings.some((finding) => finding.severity === 'HIGH' && /OTP|PIN/i.test(finding.pattern)));
});

test('analysis preserves low confidence for ordinary content rather than inflating risk', async () => {
  const result = await (await import('../src/server/geminiAnalyzer.ts')).analyzeSubmission(
    { channel: 'sms', content: 'The library book is ready for pickup tomorrow.', contextNote: '' },
    benignAi,
  );
  assert.equal(result.risk_level, 'NO_OBVIOUS_WARNING_SIGNS');
  assert.equal(result.confidence, 'LOW');
  assert.equal(result.detected_patterns.length, 0);
  assert.equal(ScamAnalysisResultSchema.safeParse(result).success, true);
});

test('UPI parsing extracts payee fields and leaves an unrelated message unclassified', () => {
  const payment = parseUpiDetails(
    'upi://pay?pa=shop%40okaxis&pn=Corner%20Shop&am=125.50&tn=Lunch',
    'upi_link',
  );
  assert.equal(payment.details.has_upi_uri, true);
  assert.equal(payment.details.detected_vpas[0], 'shop@okaxis');
  assert.equal(payment.details.payee_name, 'Corner Shop');
  assert.equal(payment.details.amount, '125.50');
  assert.equal(payment.details.transaction_note, 'Lunch');

  const ordinary = parseUpiDetails('We will meet at the station at 6 pm.', 'message');
  assert.equal(ordinary.details.payment_pattern, 'general_payment');
  assert.deepEqual(ordinary.upiRedFlags, []);
});

test('document output parsing validates suspicious findings and rejects malformed provider output', () => {
  const parsed = parseDocumentAnalysisOutput(
    JSON.stringify({
      documentType: 'Courier notice',
      riskLevel: 'HIGH',
      executiveSummary: 'The notice requests a small payment to release a parcel.',
      keyPoints: ['Pay within one hour'],
      redFlags: [{ claim: 'Pay a release fee', reason: 'Unsolicited delivery fees can be fraudulent.', severity: 'HIGH' }],
      requestedActions: ['Open the included payment link'],
      safeNextSteps: ['Check tracking through the courier’s official app.'],
      confidence: 'HIGH',
    }),
    'delivery.pdf',
    'application/pdf',
    512,
  );
  assert.equal(parsed.riskLevel, 'HIGH');
  assert.equal(parsed.redFlags[0]?.severity, 'HIGH');
  assert.equal(parsed.byteSize, 512);
  assert.ok(Number.isFinite(Date.parse(parsed.analyzedAt)));
  assert.throws(() => parseDocumentAnalysisOutput('{broken', 'delivery.pdf', 'application/pdf', 512), /could not be parsed/i);
  assert.throws(() => parseDocumentAnalysisOutput('{"riskLevel":"HIGH"}', 'delivery.pdf', 'application/pdf', 512), /schema validation/i);
});

test('conversation analysis keeps a benign two-message exchange low risk without inventing escalation', async () => {
  const input = ConversationRequestSchema.parse({
    channel: 'whatsapp',
    messages: [
      { id: 'm1', sender: 'sender', timestampLabel: '10:00', text: 'The meeting is at 3 pm.' },
      { id: 'm2', sender: 'user', timestampLabel: '10:01', text: 'Thanks, I will be there.' },
    ],
  });
  const result = await analyzeConversationSubmission(input, null);
  assert.equal(result.escalation_detected, false);
  assert.deepEqual(result.risk_trajectory, ['NO_OBVIOUS_WARNING_SIGNS', 'NO_OBVIOUS_WARNING_SIGNS']);
  assert.equal(result.turn_findings[0]?.timestampLabel, '10:00');
});

test('decision scoring maps calibrated gates, choices, and severity values from the provider boundary', async () => {
  const decisionClient: DecisionAiClient = {
    decisions: {
      async create() {
        return {
          answers: {
            asks_secret_credentials: { type: 'noul', noul: 0.9, confidence: 0.9 },
            creates_artificial_urgency: { type: 'noul', noul: 0.55, confidence: 0.55 },
            impersonates_authority: { type: 'noul', noul: 0.2, confidence: 0.8 },
            demands_payment_or_fee: { type: 'noul', noul: 0.1, confidence: 0.9 },
            scam_category: { type: 'choice', choice: 'upi_payment', confidence: 0.85, probabilities: { upi_payment: 0.85, other: 0.15 } },
            severity_rubric: {
              type: 'score',
              score: 4,
              confidence: 0.8,
              legend: { '0': 'Routine', '4': 'Critical threat' },
              probabilities: { '0': 0.2, '4': 0.8 },
            },
          },
        };
      },
    },
  };

  const result = await evaluateWithDecisionModel(
    DecisionEvaluationRequestSchema.parse({ content: 'Enter your UPI PIN to receive a refund.' }),
    decisionClient,
  );
  assert.equal(result.noulGates.length, 4);
  assert.equal(result.noulGates[0]?.triggered, true);
  assert.equal(result.noulGates[1]?.triggered, true);
  assert.equal(result.noulGates[2]?.triggered, false);
  assert.equal(result.categoryChoice.chosenCategory, 'upi_payment');
  assert.equal(result.severityRubric.normalizedScore, 1);
  assert.equal(result.severityRubric.topLevelLabel, 'Critical threat');
});

test('decision scoring rejects incomplete provider answers instead of returning a partial score', async () => {
  const decisionClient: DecisionAiClient = {
    decisions: { async create() { return { answers: {} }; } },
  };
  await assert.rejects(
    evaluateWithDecisionModel(DecisionEvaluationRequestSchema.parse({ content: 'Review this message.' }), decisionClient),
    /Missing calibrated noul answer/,
  );
});

test('QR payload classification treats payment, unsafe schemes, web links, and plain text distinctly', () => {
  assert.equal(inspectQrPayloadRisks('upi://pay?pa=receiver@upi').scheme, 'upi_payment');
  assert.equal(inspectQrPayloadRisks('javascript:alert(1)').scheme, 'unsafe_scheme');
  assert.equal(inspectQrPayloadRisks('https://example.org/info').scheme, 'https_url');
  const plain = inspectQrPayloadRisks('Community center event at 7 pm');
  assert.equal(plain.scheme, 'plain_text');
  assert.deepEqual(plain.findings, []);
});

test('QR decoding sanitizes browser-provided results when the image itself has no QR code', () => {
  const validation = validateUploadedImage({
    name: 'plain.png',
    mimeType: 'image/png',
    base64Data: tinyPngBase64(),
  });
  assert.equal(validation.ok, true);
  if (!validation.ok) return;

  const decoded = decodeQrFromImage(validation.image, ['  upi://pay?pa=payee@upi\u0000  ', 'upi://pay?pa=payee@upi']);
  assert.equal(decoded.method, 'local_client_qr');
  assert.deepEqual(decoded.payloads, ['upi://pay?pa=payee@upi']);
});

test('multimodal evidence correlates a refund message with an outgoing payment QR', () => {
  const correlation = correlateEvidence({
    userText: 'Scan this QR to receive your refund.',
    extractions: [
      {
        fileName: 'qr.png', mimeType: 'image/png', width: 16, height: 16, byteSize: 100,
        extractedText: '', qrPayloads: ['upi://pay?pa=collect@upi'], qrDecodeMethod: 'local_client_qr',
        visualWarnings: [], ocrUncertainty: null,
      },
    ],
    detectedPatterns: [],
  });
  assert.ok(correlation.correlated.some((finding) => finding.severity === 'HIGH' && finding.sources.includes('qr_code')));
  assert.equal(correlation.conflictingSignals.length, 1);
  assert.match(correlation.conflictingSignals[0] ?? '', /outgoing UPI payment/i);
});

test('health and dataset routes return stable liveness and benchmark metadata contracts', async () => {
  const server = await startTestServer({ disableRateLimit: true });
  try {
    const healthResponse = await fetch(serverUrl(server, '/api/health'));
    assert.equal(healthResponse.status, 200);
    assert.equal(healthResponse.headers.get('x-content-type-options'), 'nosniff');
    const health: unknown = await healthResponse.json();
    assert.ok(isRecord(health));
    assert.equal(health.ok, true);

    const datasetResponse = await fetch(serverUrl(server, '/api/evaluate/dataset'));
    const dataset: unknown = await datasetResponse.json();
    assert.ok(isRecord(dataset));
    assert.equal(dataset.totalCases, BENCHMARK_DATASET.length);
    assert.ok(Array.isArray(dataset.cases));
    assert.equal(dataset.cases.length, BENCHMARK_DATASET.length);
    const firstCase: unknown = dataset.cases[0];
    assert.ok(isRecord(firstCase));
    assert.equal('content' in firstCase, false);
  } finally {
    await closeTestServer(server);
  }
});

test('API routes reject missing and wrong-typed fields with the existing JSON error envelope', async () => {
  const server = await startTestServer({ disableRateLimit: true });
  const invalidCases: Array<[string, unknown]> = [
    ['/api/analyze', { channel: 'sms', content: 7 }],
    ['/api/analyze/multimodal', { textContent: '', images: 'not-an-array' }],
    ['/api/analyze/conversation', { messages: [{ id: 'x', sender: 'friend', text: 'hello' }] }],
    ['/api/analyze/upi', { content: null }],
    ['/api/decisions/evaluate', {}],
    ['/api/documents/analyze', { fileName: 'notice.pdf', mimeType: 'unknown', base64Data: 'abc' }],
    ['/api/documents/ask', { fileName: 'notice.pdf', mimeType: 'application/pdf', base64Data: 'abc' }],
    ['/api/search/verify', { query: 18 }],
    ['/api/advisor/chat', { message: ' ' }],
  ];
  try {
    for (const [route, body] of invalidCases) {
      const response = await postJson(server, route, body);
      assert.equal(response.status, 400, `${route} should reject its invalid request`);
      const payload: unknown = await response.json();
      assert.ok(isRecord(payload));
      assert.equal(typeof payload.error, 'string');
      assert.ok(String(payload.error).length > 0);
    }
  } finally {
    await closeTestServer(server);
  }
});

test('text analysis response flows into guided verification with specific, safe next steps', async () => {
  const server = await startTestServer({ aiClient: benignAi, disableRateLimit: true });
  const rawText = 'Police say a case is filed. Enter your OTP now and do not call anyone.';
  try {
    const response = await postJson(server, '/api/analyze', { channel: 'sms', content: rawText });
    assert.equal(response.status, 200);
    const payload: unknown = await response.json();
    const result = ScamAnalysisResultSchema.parse(payload);
    assert.equal(result.risk_level, 'HIGH');
    assert.ok(result.detected_patterns.length > 0);

    const session: ActiveSessionAnalysis = {
      workspaceOrigin: 'message', title: 'Suspicious SMS', channel: 'sms', rawText, contextNote: '', result,
    };
    const plan = buildVerificationPlan(session);
    assert.equal(plan.riskLevel, 'HIGH');
    assert.equal(plan.steps.length, 6);
    assert.match(plan.steps.find((step) => step.id === 'step-independent')?.instruction ?? '', /1930|police station/i);
    assert.match(plan.boundaryNotice, /never verifies real identities/i);
  } finally {
    await closeTestServer(server);
  }
});

test('conversation endpoint preserves an escalating timeline and safe user journey', async () => {
  const server = await startTestServer({ aiClient: benignAi, disableRateLimit: true });
  try {
    const response = await postJson(server, '/api/analyze/conversation', {
      channel: 'whatsapp',
      messages: [
        { id: 'm1', sender: 'sender', timestampLabel: '09:00', text: 'Your bank KYC needs review.' },
        { id: 'm2', sender: 'sender', timestampLabel: '09:02', text: 'Enter your OTP immediately or your account will be blocked.' },
      ],
    });
    assert.equal(response.status, 200);
    const result = ConversationAnalysisResultSchema.parse(await response.json());
    assert.equal(result.escalation_detected, true);
    assert.deepEqual(result.risk_trajectory, ['NO_OBVIOUS_WARNING_SIGNS', 'HIGH']);
    assert.ok(result.detected_patterns.some((pattern) => /OTP|credential/i.test(pattern.pattern)));
  } finally {
    await closeTestServer(server);
  }
});

test('UPI API journey explains an unexpected PIN request and keeps payment verification independent', async () => {
  const server = await startTestServer({ aiClient: benignAi, disableRateLimit: true });
  const rawText = 'Enter your UPI PIN to receive your refund from the unknown sender.';
  try {
    const response = await postJson(server, '/api/analyze/upi', { content: rawText });
    assert.equal(response.status, 200);
    const result = UpiAnalysisResultSchema.parse(await response.json());
    assert.equal(result.risk_level, 'HIGH');
    assert.equal(result.upi_details.payment_pattern, 'pin_or_otp_prompt');
    assert.ok(result.avoid_actions.some((action) => /PIN/i.test(action)));

    const plan = buildVerificationPlan({
      workspaceOrigin: 'upi', title: 'Unexpected refund request', channel: 'whatsapp',
      rawText, contextNote: '', result,
    });
    assert.match(plan.steps.find((step) => step.id === 'step-independent')?.instruction ?? '', /UPI app directly/i);
    assert.match(plan.steps.find((step) => step.id === 'step-pause-payment')?.instruction ?? '', /Do not transfer money/i);
  } finally {
    await closeTestServer(server);
  }
});

test('multimodal API journey inspects a QR payment locally and returns actionable risk without AI credentials', async () => {
  const server = await startTestServer({ multimodalAiClient: null, disableRateLimit: true });
  try {
    const response = await postJson(server, '/api/analyze/multimodal', {
      channel: 'whatsapp',
      textContent: 'You have a refund. Scan the code to receive it.',
      images: [{
        name: 'refund.png', mimeType: 'image/png', base64Data: tinyPngBase64(),
        clientQrPayloads: ['upi://pay?pa=refunddesk@upi&am=900'],
      }],
    });
    assert.equal(response.status, 200);
    const result = MultimodalAnalysisResultSchema.parse(await response.json());
    assert.equal(result.file_extractions[0]?.qrDecodeMethod, 'local_client_qr');
    assert.equal(result.file_extractions[0]?.qrPayloads[0], 'upi://pay?pa=refunddesk@upi&am=900');
    assert.equal(result.risk_level, 'HIGH');
    assert.ok(result.correlated_findings.some((finding) => finding.severity === 'HIGH'));
    assert.ok(result.ai_status_note);
  } finally {
    await closeTestServer(server);
  }
});

test('document API reports invalid file signatures as client errors and valid files without a key as unavailable', async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const server = await startTestServer({ disableRateLimit: true });
  try {
    const invalid = await postJson(server, '/api/documents/analyze', {
      fileName: 'forged.pdf', mimeType: 'application/pdf',
      base64Data: Buffer.from('plain text').toString('base64'),
    });
    assert.equal(invalid.status, 400);
    const invalidBody: unknown = await invalid.json();
    assert.ok(isRecord(invalidBody));
    assert.match(String(invalidBody.error), /signature/i);

    const valid = await postJson(server, '/api/documents/analyze', {
      fileName: 'valid.pdf', mimeType: 'application/pdf',
      base64Data: Buffer.from('%PDF-1.7\n').toString('base64'),
    });
    assert.equal(valid.status, 503);
    const validBody: unknown = await valid.json();
    assert.ok(isRecord(validBody));
    assert.match(String(validBody.error), /API key is not configured/i);
  } finally {
    await closeTestServer(server);
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});

test('benchmark endpoint streams one progress record per case and a final metrics summary', async () => {
  const server = await startTestServer({ aiClient: benignAi, disableRateLimit: true });
  try {
    const response = await postJson(server, '/api/evaluate/run', {});
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /application\/x-ndjson/i);
    const lines = (await response.text()).trim().split('\n').map((line): unknown => JSON.parse(line));
    assert.equal(lines.length, BENCHMARK_DATASET.length + 1);
    assert.ok(lines.slice(0, -1).every((line) => isRecord(line) && line.type === 'progress'));
    const final = lines.at(-1);
    assert.ok(isRecord(final));
    assert.equal(final.type, 'summary');
    assert.ok(isRecord(final.summary));
    assert.equal(final.summary.completedCases, BENCHMARK_DATASET.length);
  } finally {
    await closeTestServer(server);
  }
});

test('oversized JSON bodies are rejected by the configured parser limit', async () => {
  const server = await startTestServer({ disableRateLimit: true });
  try {
    const response = await postJson(server, '/api/analyze', { channel: 'sms', content: 'x'.repeat(70_000) });
    assert.equal(response.status, 413);
    assert.match(response.headers.get('content-type') ?? '', /application\/json/i);
    const payload: unknown = await response.json();
    assert.ok(isRecord(payload));
    assert.equal(payload.error, 'Request body exceeds the allowed size limit.');

    const malformed = await fetch(serverUrl(server, '/api/analyze'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"channel":',
    });
    assert.equal(malformed.status, 400);
    const malformedBody: unknown = await malformed.json();
    assert.ok(isRecord(malformedBody));
    assert.equal(malformedBody.error, 'Request body contains malformed JSON.');
  } finally {
    await closeTestServer(server);
  }
});

test('empty graph data still links submitted evidence directly to its risk assessment', async () => {
  const analysis = await (await import('../src/server/geminiAnalyzer.ts')).analyzeSubmission(
    { channel: 'sms', content: 'Routine library reminder.', contextNote: '' },
    benignAi,
  );
  const session: ActiveSessionAnalysis = {
    workspaceOrigin: 'message', title: 'Routine reminder', channel: 'sms',
    rawText: 'Routine library reminder.', contextNote: '', result: analysis,
  };
  const graph = buildIntelligenceGraph(session);
  assert.equal(graph.nodes.filter((node) => node.category === 'source').length, 1);
  assert.equal(graph.nodes.filter((node) => node.category === 'risk').length, 1);
  assert.ok(graph.edges.some((edge) => edge.relation === 'assessed as'));
  assert.ok(graph.edges.every((edge) => graph.nodes.some((node) => node.id === edge.from) && graph.nodes.some((node) => node.id === edge.to)));
});

test('workspace aliases preserve access to every grouped feature from the primary sidebar', () => {
  assert.equal(WORKSPACE_NAV_ITEMS.length, 7);
  assert.equal(resolveSidebarWorkspaceId('multimodal'), 'message');
  assert.equal(resolveSidebarWorkspaceId('conversation'), 'message');
  assert.equal(resolveSidebarWorkspaceId('documents'), 'message');
  assert.equal(resolveSidebarWorkspaceId('topology3d'), 'graph');
  assert.equal(resolveSidebarWorkspaceId('search'), 'verification');
  assert.equal(resolveSidebarWorkspaceId('decisions'), 'verification');
  assert.equal(resolveSidebarWorkspaceId('upi'), 'upi');
  assert.equal(resolveSidebarWorkspaceId('evaluation'), 'evaluation');
});
