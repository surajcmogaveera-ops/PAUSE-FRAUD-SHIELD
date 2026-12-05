import type {
  GroundingWebSource,
  SearchVerifyRequest,
  SearchVerifyResult,
} from '../../shared/types.ts';
import { getStandardAiClient } from '../geminiClients.ts';

const SEARCH_MODEL = 'gemini-4-hydrogen';

const SEARCH_SYSTEM_INSTRUCTION = `You are PAUSE Web Threat Search, a calm scam-verification assistant using Google Search grounding.
Help users check whether a suspicious company, phone script, job offer, investment claim, courier notice, or government/bank circular has known scam reports or what the real official process/portal is.
CRITICAL RULES:
1. Base factual claims about real organizations, official portals, and reported scam alerts on Google Search results.
2. Never tell users to share OTPs, PINs, or pay deposits.
3. Remind users to verify official customer-care numbers and websites independently.
4. Keep your response well-structured and easy to scan in plain English.`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

export function sanitizeGroundingSources(groundingMetadata: unknown): {
  sources: GroundingWebSource[];
  searchQueries: string[];
} {
  const seen = new Set<string>();
  const sources: GroundingWebSource[] = [];

  const metadata = isRecord(groundingMetadata) ? groundingMetadata : {};
  const chunks = isUnknownArray(metadata.groundingChunks) ? metadata.groundingChunks : [];

  for (const chunk of chunks) {
    if (!isRecord(chunk) || !isRecord(chunk.web)) continue;
    const uri = chunk.web.uri;
    const title = chunk.web.title;
    if (typeof uri !== 'string') continue;
    try {
      const parsed = new URL(uri);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      if (seen.has(parsed.href)) continue;
      seen.add(parsed.href);
      sources.push({
        title: typeof title === 'string' && title.trim() ? title.trim() : parsed.hostname,
        uri: parsed.href,
      });
    } catch {
      // Ignore malformed URI
    }
  }

  const searchQueries = isUnknownArray(metadata.webSearchQueries)
    ? metadata.webSearchQueries.filter((query): query is string => typeof query === 'string')
    : [];

  return { sources, searchQueries };
}

export async function verifyClaimWithGoogleSearch(
  input: SearchVerifyRequest,
): Promise<SearchVerifyResult> {
  const ai = getStandardAiClient();

  const prompt = [
    'Verify the following claim, organization, link, or scam pattern using Google Search and explain in plain English whether there are known scam advisories or what the official procedure is.',
    input.contextNote.trim() ? `Additional user context: ${input.contextNote.trim()}` : '',
    `Query to verify:\n${input.query}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model: SEARCH_MODEL,
    contents: prompt,
    config: {
      systemInstruction: SEARCH_SYSTEM_INSTRUCTION,
      tools: [{ googleSearch: {} }],
    },
  });

  const answerMarkdown = response.text?.trim();
  if (!answerMarkdown) {
    throw new Error('Search-grounded verification returned an empty response.');
  }

  const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
  const { sources, searchQueries } = sanitizeGroundingSources(groundingMetadata);

  return {
    answerMarkdown,
    sources,
    searchQueries,
    checkedAt: new Date().toISOString(),
  };
}
