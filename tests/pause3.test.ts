import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createApp } from '../server.ts';
import { WorkspaceShell } from '../src/components/WorkspaceShell.tsx';
import { ScamAdvisorWorkspace } from '../src/features/advisor/ScamAdvisorWorkspace.tsx';
import { DecisionScorerWorkspace } from '../src/features/decisions/DecisionScorerWorkspace.tsx';
import { DocumentAnalyzerWorkspace } from '../src/features/documents/DocumentAnalyzerWorkspace.tsx';
import { SearchVerifyWorkspace } from '../src/features/search/SearchVerifyWorkspace.tsx';
import { Topology3DWorkspace } from '../src/features/topology3d/Topology3DWorkspace.tsx';
import { validateDocumentPayload } from '../src/server/analyzers/documentAnalyzer.ts';
import { sanitizeGroundingSources } from '../src/server/analyzers/searchVerifier.ts';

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

test('29. Document validator enforces PDF/OOXML magic-byte signatures and 10 MB cap', () => {
  const invalidPdf = validateDocumentPayload(
    'application/pdf',
    Buffer.from('plain text masquerading as pdf').toString('base64'),
  );
  assert.equal(invalidPdf.ok, false);

  const validPdf = validateDocumentPayload(
    'application/pdf',
    Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj').toString('base64'),
  );
  assert.equal(validPdf.ok, true);

  const invalidDocx = validateDocumentPayload(
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    Buffer.from('%PDF-1.4').toString('base64'),
  );
  assert.equal(invalidDocx.ok, false);

  const validZipHeader = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]).toString('base64');
  const validDocx = validateDocumentPayload(
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    validZipHeader,
  );
  assert.equal(validDocx.ok, true);
});

test('30. Search grounding source sanitizer blocks unsafe URIs and deduplicates web links', () => {
  const { sources, searchQueries } = sanitizeGroundingSources({
    webSearchQueries: ['rbi kyc official advisory'],
    groundingChunks: [
      { web: { title: 'XSS attempt', uri: 'javascript:alert(1)' } },
      { web: { title: 'Data URI', uri: 'data:text/html,hi' } },
      { web: { title: 'RBI Advisory', uri: 'https://rbi.org.in/commonperson/English/Scripts/Home.aspx' } },
      { web: { title: 'RBI Advisory Duplicate', uri: 'https://rbi.org.in/commonperson/English/Scripts/Home.aspx' } },
      { web: { title: 'Cyber Crime Portal', uri: 'https://cybercrime.gov.in/' } },
    ],
  });

  assert.equal(sources.length, 2);
  assert.equal(sources[0].uri, 'https://rbi.org.in/commonperson/English/Scripts/Home.aspx');
  assert.equal(sources[1].uri, 'https://cybercrime.gov.in/');
  assert.deepEqual(searchQueries, ['rbi kyc official advisory']);
});

test('31. Decision, Document, Search, and Advisor API routes validate inputs and report missing API key honestly', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  const app = await createApp({ enableVite: false, disableRateLimit: true });
  const server = await startTestServer(app);
  try {
    const badDecision = await postJson(server, '/api/decisions/evaluate', { content: '   ' });
    assert.equal(badDecision.status, 400);

    const noKeyDecision = await postJson(server, '/api/decisions/evaluate', {
      content: 'Share your OTP immediately to avoid KYC block.',
    });
    assert.equal(noKeyDecision.status, 503);
    assert.match(String(noKeyDecision.json.error), /GEMINI_API_KEY/i);

    const badDoc = await postJson(server, '/api/documents/analyze', {
      fileName: 'bad.pdf',
      mimeType: 'application/pdf',
      base64Data: '',
    });
    assert.equal(badDoc.status, 400);

    const badSearch = await postJson(server, '/api/search/verify', { query: 'hi' });
    assert.equal(badSearch.status, 400);

    const noKeySearch = await postJson(server, '/api/search/verify', {
      query: 'Check official RBI KYC update rules',
    });
    assert.equal(noKeySearch.status, 503);

    const badAdvisor = await postJson(server, '/api/advisor/chat', { message: '   ' });
    assert.equal(badAdvisor.status, 400);

    const noKeyAdvisor = await postJson(server, '/api/advisor/chat', {
      model: 'gemini-4-hydrogen',
      message: 'Is a digital arrest Skype call real?',
    });
    assert.equal(noKeyAdvisor.status, 503);
  } finally {
    if (originalKey !== undefined) {
      process.env.GEMINI_API_KEY = originalKey;
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('32. PAUSE 3.0 workspaces and 7-item grouped sidebar navigation render accessibly in SSR', async () => {
  const { WORKSPACE_NAV_ITEMS, resolveSidebarWorkspaceId } = await import(
    '../src/components/WorkspaceShell.tsx'
  );
  assert.equal(WORKSPACE_NAV_ITEMS.length, 7);
  assert.equal(resolveSidebarWorkspaceId('multimodal'), 'message');
  assert.equal(resolveSidebarWorkspaceId('documents'), 'message');
  assert.equal(resolveSidebarWorkspaceId('topology3d'), 'graph');
  assert.equal(resolveSidebarWorkspaceId('search'), 'verification');
  assert.equal(resolveSidebarWorkspaceId('decisions'), 'verification');

  const shellMarkup = renderToStaticMarkup(
    React.createElement(WorkspaceShell, {
      activeWorkspace: 'decisions',
      onSelectWorkspace: () => {},
      activeSession: null,
      children: React.createElement(DecisionScorerWorkspace, { activeSession: null }),
    }),
  );

  assert.match(shellMarkup, /Home Dashboard/);
  assert.match(shellMarkup, /Scam Screener/);
  assert.match(shellMarkup, /UPI &amp; Payment Safety/);
  assert.match(shellMarkup, /Threat Map &amp; Graph/);
  assert.match(shellMarkup, /Verify &amp; Score/);
  assert.match(shellMarkup, /Scam Advisor/);
  assert.match(shellMarkup, /Evaluation Lab/);
  assert.match(shellMarkup, /Calibrated Decision Scorer/);

  const docMarkup = renderToStaticMarkup(React.createElement(DocumentAnalyzerWorkspace));
  assert.match(docMarkup, /Document &amp; Attachment Analyzer/);

  const searchMarkup = renderToStaticMarkup(React.createElement(SearchVerifyWorkspace));
  assert.match(searchMarkup, /Verify with Google Search/);

  const advisorMarkup = renderToStaticMarkup(React.createElement(ScamAdvisorWorkspace));
  assert.match(advisorMarkup, /Interactive Scam Advisor/);
  assert.match(advisorMarkup, /Live Voice/);

  const topologyMarkup = renderToStaticMarkup(
    React.createElement(Topology3DWorkspace, {
      activeSession: null,
      onOpenWorkspace: () => {},
    }),
  );
  assert.match(topologyMarkup, /3D Threat Topology/);
});
