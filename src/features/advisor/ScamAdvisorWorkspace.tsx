import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Globe,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  ADVISOR_CHAT_MODELS,
  type ActiveSessionAnalysis,
  type AdvisorChatModel,
  type AdvisorChatResponse,
  type GroundingWebSource,
} from '../../shared/types.ts';

interface ScamAdvisorWorkspaceProps {
  activeSession?: ActiveSessionAnalysis | null;
  onNotify?: (text: string, tone?: 'info' | 'success') => void;
}

interface ChatMessageItem {
  id: string;
  role: 'user' | 'model';
  text: string;
  sources?: GroundingWebSource[];
  modelUsed?: AdvisorChatModel;
}

interface LiveTranscriptItem {
  id: string;
  speaker: 'user' | 'advisor' | 'system';
  text: string;
}

const STARTER_PROMPTS = [
  'Someone claiming to be from CBI is threatening a digital arrest over video call. What should I do right now?',
  'A buyer sent me a QR code to "receive" Rs 5,000. Is that ever real?',
  'They asked me to install AnyDesk to complete my bank KYC. Why is that dangerous?',
];

function summarizeActiveSession(session: ActiveSessionAnalysis): string {
  return [
    `Title: ${session.title}`,
    `Channel: ${session.channel}`,
    `Risk Verdict: ${session.result.risk_level} (${session.result.risk_headline})`,
    `Summary: ${session.result.summary}`,
    session.contextNote ? `Sender claim: ${session.contextNote}` : '',
    `Submitted text excerpt: ${session.rawText.slice(0, 600)}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToInt16Array(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export function ScamAdvisorWorkspace({
  activeSession,
  onNotify,
}: ScamAdvisorWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<'chat' | 'voice'>('chat');

  // Text Chat State
  const [chatModel, setChatModel] = useState<AdvisorChatModel>('gemini-4-hydrogen');
  const [useGoogleSearch, setUseGoogleSearch] = useState(true);
  const [includeScanContext, setIncludeScanContext] = useState(true);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Live Voice State (gemini-4-live)
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>([]);
  const [liveTextInput, setLiveTextInput] = useState('');

  const isMicMutedRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  useEffect(() => {
    isMicMutedRef.current = isMicMuted;
  }, [isMicMuted]);

  const stopLiveVoice = () => {
    try {
      processorRef.current?.disconnect();
    } catch {
      // Ignore cleanup error
    }
    processorRef.current = null;

    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        track.stop();
      }
      micStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore stop error
      }
    }
    activeSourcesRef.current.clear();

    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    nextStartTimeRef.current = 0;

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore ws close error
      }
      wsRef.current = null;
    }

    setVoiceStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
  };

  useEffect(() => {
    return () => {
      stopLiveVoice();
    };
  }, []);

  const schedulePcmPlayback = (base64Audio: string) => {
    if (!outputCtxRef.current) return;
    const ctx = outputCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const int16 = base64ToInt16Array(base64Audio);
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i += 1) {
      float32[i] = int16[i] / 32768;
    }

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
    };
  };

  const appendTranscript = (speaker: LiveTranscriptItem['speaker'], text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker && speaker !== 'system') {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: `${last.text} ${clean}`.trim(),
        };
        return updated;
      }
      return [...prev, { id: `${Date.now()}-${Math.random()}`, speaker, text: clean }];
    });
  };

  const startLiveVoice = async () => {
    if (voiceStatus === 'connecting' || voiceStatus === 'live') return;
    setVoiceError(null);
    setVoiceStatus('connecting');
    setTranscripts([]);

    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Microphone capture is not supported in this browser.');
      setVoiceStatus('error');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      micStreamRef.current = stream;

      const InputAudioCtx = window.AudioContext;
      const inputCtx = new InputAudioCtx({ sampleRate: 16000 });
      const outputCtx = new InputAudioCtx({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = 0;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const contextStr =
        activeSession && includeScanContext ? summarizeActiveSession(activeSession) : '';
      const qs = contextStr ? `?context=${encodeURIComponent(contextStr)}` : '';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live-advisor${qs}`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            error?: string;
          };

          if (msg.error) {
            setVoiceError(msg.error);
            setVoiceStatus('error');
            stopLiveVoice();
            return;
          }
          if (msg.ready) {
            setVoiceStatus('live');
            appendTranscript('system', 'Live Voice Coach connected. Speak naturally.');
          }
          if (msg.interrupted) {
            for (const src of activeSourcesRef.current) {
              try {
                src.stop();
              } catch {
                // Ignore
              }
            }
            activeSourcesRef.current.clear();
            nextStartTimeRef.current = 0;
          }
          if (msg.audio) {
            schedulePcmPlayback(msg.audio);
          }
          if (msg.inputTranscript) {
            appendTranscript('user', msg.inputTranscript);
          }
          if (msg.outputTranscript) {
            appendTranscript('advisor', msg.outputTranscript);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        setVoiceError('Live Voice WebSocket connection failed.');
        setVoiceStatus('error');
        stopLiveVoice();
      };

      ws.onclose = () => {
        stopLiveVoice();
      };

      const sourceNode = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (audioEvent) => {
        if (isMicMutedRef.current) return;
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

        const floatSamples = audioEvent.inputBuffer.getChannelData(0);
        const pcm16 = new Int16Array(floatSamples.length);
        for (let i = 0; i < floatSamples.length; i += 1) {
          const s = Math.max(-1, Math.min(1, floatSamples[i]));
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }
        const b64 = arrayBufferToBase64(pcm16.buffer);
        wsRef.current.send(JSON.stringify({ audio: b64 }));
      };

      sourceNode.connect(processor);
      processor.connect(inputCtx.destination);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not access your microphone. Please check browser permissions.';
      setVoiceError(msg);
      setVoiceStatus('error');
      stopLiveVoice();
    }
  };

  const handleSendLiveText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveTextInput.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return;
    }
    const text = liveTextInput.trim();
    wsRef.current.send(JSON.stringify({ text }));
    appendTranscript('user', text);
    setLiveTextInput('');
  };

  const handleSendChat = async (promptText?: string) => {
    const content = (promptText ?? chatInput).trim();
    if (!content || chatLoading) return;

    setChatError(null);
    setChatLoading(true);
    const userTurn: ChatMessageItem = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: content,
    };

    const nextMessages = [...messages, userTurn];
    setMessages(nextMessages);
    if (!promptText) {
      setChatInput('');
    }

    try {
      const response = await fetch('/api/advisor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: chatModel,
          message: content,
          history: messages.map((m) => ({ role: m.role, text: m.text })),
          useGoogleSearch,
          activeScanContext:
            activeSession && includeScanContext ? summarizeActiveSession(activeSession) : '',
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | AdvisorChatResponse
        | { error?: string }
        | null;

      if (!response.ok || !payload || !('reply' in payload)) {
        const msg =
          payload && 'error' in payload && typeof payload.error === 'string'
            ? payload.error
            : 'Scam Advisor could not reply right now.';
        setChatError(msg);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: payload.reply,
          sources: payload.sources,
          modelUsed: payload.modelUsed,
        },
      ]);
      onNotify?.('Advisor reply ready', 'success');
    } catch {
      setChatError('Network error while contacting Scam Advisor.');
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-2">
          <span className="text-xs font-semibold tracking-wider text-[#38E8FF]">
            UNIFIED SCAM ADVISOR · CHAT &amp; LIVE VOICE
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Interactive Scam Advisor
          </h1>
          <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
            Ask multi-turn questions in Text Chat (with optional Google Search) or speak directly with the real-time Gemini 4 Live voice coach during an active scam call.
          </p>
        </div>

        {/* Mode Switch */}
        <div
          role="tablist"
          aria-label="Advisor mode"
          className="inline-flex rounded-xl p-1 bg-[#0F172A] border border-[#00D4FF]/25 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'chat'}
            onClick={() => setActiveTab('chat')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'chat'
                ? 'bg-gradient-to-r from-[#00D4FF] to-[#39FF14] text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Text Chat</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'voice'}
            onClick={() => setActiveTab('voice')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'voice'
                ? 'bg-gradient-to-r from-[#00D4FF] to-[#39FF14] text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Live Voice</span>
          </button>
        </div>
      </div>

      {/* Shared Active Scan Context Option */}
      {activeSession && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-900 border border-[#39FF14]/45 text-xs">
          <div className="flex items-center gap-2 text-[#5BFF7F]">
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Active scan available: <strong>{activeSession.title}</strong> ({activeSession.result.risk_level})
            </span>
          </div>
          <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={includeScanContext}
              onChange={(e) => setIncludeScanContext(e.target.checked)}
              className="rounded border-[#00D4FF]/25 accent-[#39FF14]"
            />
            <span>Share active scan context with Advisor</span>
          </label>
        </div>
      )}

      {activeTab === 'chat' ? (
        <div className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-5 sm:p-6 space-y-5">
          {/* Chat Settings Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#00D4FF]/25">
            <div className="flex items-center gap-2.5">
              <label htmlFor="advisor-model-select" className="text-xs font-medium text-slate-300">
                Model:
              </label>
              <select
                id="advisor-model-select"
                value={chatModel}
                onChange={(e) => setChatModel(e.target.value as AdvisorChatModel)}
                className="rounded-lg bg-[#060C18] border border-[#00D4FF]/25 px-3 py-1.5 text-xs text-white focus:border-[#39FF14] focus:outline-none"
              >
                {ADVISOR_CHAT_MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m === 'gemini-4-hydrogen'
                      ? 'Gemini 4 Hydrogen (Balanced)'
                      : 'Gemini 3.1 Flash Lite (Fast)'}
                  </option>
                ))}
              </select>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={useGoogleSearch}
                onChange={(e) => setUseGoogleSearch(e.target.checked)}
                className="rounded border-[#00D4FF]/25 accent-[#39FF14]"
              />
              <Globe className="w-3.5 h-3.5 text-[#38E8FF]" aria-hidden="true" />
              <span>Enable Google Search grounding</span>
            </label>
          </div>

          {/* Starter Prompts */}
          {messages.length === 0 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Ask anything or start with a common urgent scenario:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSendChat(prompt)}
                    className="p-3.5 rounded-xl bg-[#060C18] hover:bg-slate-800 border border-[#00D4FF]/25 hover:border-[#39FF14]/45 text-left text-xs text-slate-200 leading-relaxed transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Conversation Thread */}
          {messages.length > 0 && (
            <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 space-y-2.5 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#00D4FF]/15 border border-[#00D4FF]/25 text-white'
                        : 'bg-[#060C18] border border-[#39FF14]/45 text-slate-100'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="pt-2 border-t border-[#00D4FF]/25 space-y-1">
                        <span className="block text-[11px] font-semibold text-[#38E8FF]">
                          Grounded Web Sources
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {msg.sources.map((s) => (
                            <a
                              key={s.uri}
                              href={s.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-[#5BFF7F] hover:underline"
                            >
                              <span>{s.title}</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {chatLoading && (
                <div className="flex items-center gap-2 text-xs text-[#38E8FF]">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>PAUSE Advisor is thinking...</span>
                </div>
              )}
            </div>
          )}

          {chatError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FF2A5F]/12 border border-[#FF2A5F]/55 text-[#FFD6DF] text-xs"
            >
              <AlertCircle className="w-4 h-4 text-[#FF5C8A] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{chatError}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendChat();
            }}
            className="flex flex-col sm:flex-row gap-3"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask if a call, link, document, or payment demand is safe..."
              className="flex-1 rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] focus:outline-none px-4 py-2.5 text-sm text-white placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={chatLoading || !chatInput.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-slate-950 bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] shadow-[0_0_18px_rgba(0,212,255,0.2)] disabled:opacity-50 transition-colors"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Send</span>
            </button>
          </form>
        </div>
      ) : (
        /* Live Voice Tab */
        <div className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-white">
                Real-Time Voice Coach (Gemini 4 Live)
              </h2>
              <p className="text-xs text-slate-300">
                Uses 16 kHz microphone audio streaming and 24 kHz spoken responses with interruption support.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {voiceStatus === 'live' || voiceStatus === 'connecting' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setIsMicMuted((m) => !m)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      isMicMuted
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                        : 'bg-slate-900 border-[#00D4FF]/25 text-[#38E8FF]'
                    }`}
                  >
                    {isMicMuted ? (
                      <>
                        <MicOff className="w-4 h-4" aria-hidden="true" />
                        <span>Mic Muted</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4 text-[#39FF14]" aria-hidden="true" />
                        <span>Mic Active</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={stopLiveVoice}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#FF2A5F]/18 hover:bg-[#FF2A5F]/28 border border-[#FF2A5F]/55 text-red-100 transition-colors"
                  >
                    <PhoneOff className="w-4 h-4" aria-hidden="true" />
                    <span>End Voice Session</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={startLiveVoice}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-slate-950 bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] shadow-[0_0_18px_rgba(0,212,255,0.2)] transition-colors"
                >
                  <Mic className="w-4 h-4" aria-hidden="true" />
                  <span>Start Live Voice Session</span>
                </button>
              )}
            </div>
          </div>

          {voiceError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-4 rounded-xl bg-[#FF2A5F]/12 border border-[#FF2A5F]/55 text-[#FFD6DF] text-xs"
            >
              <AlertCircle className="w-4 h-4 text-[#FF5C8A] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{voiceError}</span>
            </div>
          )}

          {/* Transcript Feed */}
          <div className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4 min-h-[220px] max-h-[340px] overflow-y-auto space-y-3">
            {transcripts.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-12">
                Press &ldquo;Start Live Voice Session&rdquo; and allow microphone access to talk in real time.
              </p>
            ) : (
              transcripts.map((entry) => (
                <div
                  key={entry.id}
                  className={`text-xs leading-relaxed ${
                    entry.speaker === 'system'
                      ? 'text-[#38E8FF] italic'
                      : entry.speaker === 'user'
                        ? 'text-white'
                        : 'text-[#5BFF7F]'
                  }`}
                >
                  {entry.speaker !== 'system' && (
                    <strong className="uppercase tracking-wider mr-2">
                      {entry.speaker === 'user' ? 'You:' : 'Advisor:'}
                    </strong>
                  )}
                  <span>{entry.text}</span>
                </div>
              ))
            )}
          </div>

          {voiceStatus === 'live' && (
            <form onSubmit={handleSendLiveText} className="flex gap-2.5">
              <input
                type="text"
                value={liveTextInput}
                onChange={(e) => setLiveTextInput(e.target.value)}
                placeholder="Or type a message into the live voice session..."
                className="flex-1 rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] focus:outline-none px-4 py-2 text-xs text-white placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-[#00D4FF]/25 text-[#38E8FF]"
              >
                Send Text
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
