import { Modality, type LiveServerMessage } from '@google/genai';
import type { IncomingMessage } from 'http';
import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { getConfiguredGeminiApiKey, getV1BetaAiClient } from './geminiClients.ts';

const LIVE_VOICE_SYSTEM_INSTRUCTION = `You are PAUSE Live Voice Coach, a calm, reassuring scam-prevention specialist speaking in real time with someone who may be dealing with a suspicious phone call, WhatsApp message, UPI request, or digital arrest threat.
Keep spoken replies concise (2 to 4 short sentences), calm, and practical.
Remind callers immediately never to share OTPs, UPI PINs, or install remote screen-sharing apps like AnyDesk/TeamViewer, and tell them they can hang up right now and dial 1930 in India if money was lost.`;

export function attachLiveVoiceServer(httpServer: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request: IncomingMessage, socket, head) => {
    const pathname = (request.url ?? '').split('?')[0];
    if (pathname !== '/ws/live-advisor') {
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', async (clientWs: WebSocket, request: IncomingMessage) => {
    const apiKey = getConfiguredGeminiApiKey();
    if (!apiKey) {
      clientWs.send(
        JSON.stringify({
          error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to use Live Voice.',
        }),
      );
      clientWs.close();
      return;
    }

    const reqUrl = new URL(request.url ?? '/ws/live-advisor', 'http://localhost');
    const contextParam = (reqUrl.searchParams.get('context') ?? '').slice(0, 1200).trim();
    const systemInstruction = contextParam
      ? `${LIVE_VOICE_SYSTEM_INSTRUCTION}\n\nActive scan summary for context:\n${contextParam}`
      : LIVE_VOICE_SYSTEM_INSTRUCTION;

    let session: Awaited<ReturnType<ReturnType<typeof getV1BetaAiClient>['live']['connect']>> | null =
      null;
    let closed = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      const liveAi = getV1BetaAiClient();
      session = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: 'Zephyr',
              },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction,
        },
        callbacks: {
          onopen: () => {
            safeSend({ ready: true });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              safeSend({ inputTranscript: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              safeSend({ outputTranscript: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ audio: part.inlineData.data });
              }
            }
            if (content?.interrupted) {
              safeSend({ interrupted: true });
            }
            if (content?.turnComplete) {
              safeSend({ turnComplete: true });
            }
          },
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : 'Live voice connection encountered an error.';
            safeSend({ error: msg });
          },
          onclose: () => {
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not start Gemini Live session.';
      safeSend({ error: msg });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session || closed) return;
      try {
        const parsed = JSON.parse(raw.toString()) as {
          audio?: string;
          text?: string;
          contextUpdate?: string;
        };

        if (typeof parsed.audio === 'string' && parsed.audio.length > 0) {
          session.sendRealtimeInput({
            audio: {
              data: parsed.audio,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (typeof parsed.text === 'string' && parsed.text.trim()) {
          session.sendRealtimeInput({
            text: parsed.text.trim().slice(0, 2000),
          });
        } else if (typeof parsed.contextUpdate === 'string' && parsed.contextUpdate.trim()) {
          session.sendContextUpdate({
            systemInstruction: `${LIVE_VOICE_SYSTEM_INSTRUCTION}\n\nUpdated context:\n${parsed.contextUpdate.trim().slice(0, 1200)}`,
          });
        }
      } catch {
        // Ignore malformed client frames cleanly
      }
    });

    const cleanup = () => {
      if (closed) return;
      closed = true;
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });
}
