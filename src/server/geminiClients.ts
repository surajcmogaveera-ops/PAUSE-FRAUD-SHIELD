import { GoogleGenAI } from '@google/genai';

let cachedStandardClient: GoogleGenAI | null = null;
let cachedV1BetaClient: GoogleGenAI | null = null;

export function getConfiguredGeminiApiKey(): string | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return apiKey;
}

export function getStandardAiClient(): GoogleGenAI {
  const apiKey = getConfiguredGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }
  if (!cachedStandardClient) {
    cachedStandardClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedStandardClient;
}

export function getV1BetaAiClient(): GoogleGenAI {
  const apiKey = getConfiguredGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
  }
  if (!cachedV1BetaClient) {
    cachedV1BetaClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedV1BetaClient;
}

export function formatGeminiRouteError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (rawMessage === 'GEMINI_API_KEY_NOT_CONFIGURED') {
    return {
      status: 503,
      message: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/403|PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Please verify your API key in Settings > Secrets.',
    };
  }
  if (/429|RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  if (/400|INVALID_ARGUMENT|safety|prohibited|blocked/i.test(rawMessage)) {
    return {
      status: 400,
      message: 'The request could not be processed by Gemini safety or input rules. Please adjust your input.',
    };
  }
  return {
    status: 502,
    message: rawMessage || 'Upstream Gemini service error. Please try again.',
  };
}
