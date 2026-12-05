import React, { useRef, useState } from 'react';
import { ClipboardCheck, Network } from 'lucide-react';
import { AnalysisResultView } from '../../components/AnalysisResultView.tsx';
import { ScamChecker } from '../../components/ScamChecker.tsx';
import { ScanningOverlay } from '../../components/ScanningOverlay.tsx';
import type { SampleScenario } from '../../data/sampleScenarios.ts';
import {
  MAX_CONTENT_LENGTH,
  ScamAnalysisResultSchema,
  type ActiveSessionAnalysis,
  type ChannelType,
  type ScamAnalysisResult,
  type WorkspaceId,
} from '../../shared/types.ts';

const CLIENT_TIMEOUT_MS = 24000;
const URL_HINT_REGEX = /\b(?:https?:\/\/|www\.|[a-z0-9-]+\.(?:com|in|org|net|xyz|top|ly|info|co\.in))/i;

interface MessageWorkspaceProps {
  initialChannel: ChannelType;
  onAnalysisComplete: (session: ActiveSessionAnalysis) => void;
  onOpenWorkspace: (id: WorkspaceId) => void;
  onNotify: (text: string, tone?: 'info' | 'success') => void;
}

export function MessageWorkspace({
  initialChannel,
  onAnalysisComplete,
  onOpenWorkspace,
  onNotify,
}: MessageWorkspaceProps) {
  const [channel, setChannel] = useState<ChannelType>(initialChannel);
  const [content, setContent] = useState('');
  const [contextNote, setContextNote] = useState('');
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [result, setResult] = useState<ScamAnalysisResult | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement | null>(null);

  React.useEffect(() => {
    setChannel(initialChannel);
  }, [initialChannel]);

  const handleSelectScenario = (scenario: SampleScenario) => {
    setChannel(scenario.channel);
    setContent(scenario.content);
    setContextNote(scenario.contextNote);
    setActiveScenarioId(scenario.id);
    setValidationError(null);
    setRequestError(null);
    setResult(null);
    onNotify(`Loaded example: ${scenario.title}`, 'info');
  };

  const handleClear = () => {
    setContent('');
    setContextNote('');
    setActiveScenarioId(null);
    setValidationError(null);
    setRequestError(null);
    setResult(null);
    onNotify('Message workspace cleared', 'info');
    textareaRef.current?.focus();
  };

  const handleContentChange = (next: string) => {
    setContent(next);
    if (activeScenarioId) setActiveScenarioId(null);
    if (validationError) setValidationError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    const trimmed = content.trim();
    if (!trimmed) {
      setValidationError(
        'Please paste the message, website link, or call details you want to check.',
      );
      textareaRef.current?.focus();
      return;
    }

    if (trimmed.length > MAX_CONTENT_LENGTH) {
      setValidationError(
        `Please shorten the pasted text to ${MAX_CONTENT_LENGTH.toLocaleString()} characters or fewer.`,
      );
      textareaRef.current?.focus();
      return;
    }

    setValidationError(null);
    setRequestError(null);
    setResult(null);
    setIsLoading(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          content: trimmed,
          contextNote: contextNote.trim(),
        }),
        signal: controller.signal,
      });

      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const errMessage =
          payload &&
          typeof payload === 'object' &&
          'error' in payload &&
          typeof (payload as { error?: unknown }).error === 'string'
            ? (payload as { error: string }).error
            : 'We could not complete the check right now. Please pause and verify through an official channel before acting.';
        setRequestError(errMessage);
        return;
      }

      const validated = ScamAnalysisResultSchema.safeParse(payload);
      if (!validated.success) {
        setRequestError(
          'Received an unexpected response format. Please try again, and do not share OTPs or send money.',
        );
        return;
      }

      setResult(validated.data);
      onAnalysisComplete({
        workspaceOrigin: 'message',
        title: activeScenarioId ? 'Sample message check' : 'Single message check',
        channel,
        rawText: trimmed,
        contextNote: contextNote.trim(),
        result: validated.data,
      });

      window.requestAnimationFrame(() => {
        resultHeadingRef.current?.focus();
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setRequestError(
          'The check timed out because the connection took too long. Please try again without clicking links or paying.',
        );
      } else {
        setRequestError(
          'Unable to reach the safety check service. Check your connection and try again.',
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsLoading(false);
    }
  };

  const hasUrlInContent = URL_HINT_REGEX.test(content) || channel === 'url';

  return (
    <div className="space-y-8">
      <ScamChecker
        channel={channel}
        onChannelChange={setChannel}
        content={content}
        onContentChange={handleContentChange}
        contextNote={contextNote}
        onContextNoteChange={setContextNote}
        activeScenarioId={activeScenarioId}
        onSelectScenario={handleSelectScenario}
        onClear={handleClear}
        onSubmit={handleSubmit}
        isLoading={isLoading}
        validationError={validationError}
        textareaRef={textareaRef}
      />

      {isLoading && (
        <ScanningOverlay channel={channel} hasUrl={hasUrlInContent} />
      )}

      {!isLoading && requestError && (
        <div
          role="alert"
          className="rounded-2xl glass-panel bg-red-950/45 border border-[#FF2A5F]/55 p-6 text-red-100 space-y-2"
        >
          <h2 className="text-lg font-semibold text-white">Check could not be completed</h2>
          <p className="text-sm sm:text-base leading-relaxed">{requestError}</p>
        </div>
      )}

      {!isLoading && !requestError && result && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => onOpenWorkspace('graph')}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-[#38E8FF] bg-[#00D4FF]/10 hover:bg-[#00D4FF]/20 border border-[#00D4FF]/25 rounded-xl transition-colors"
            >
              <Network className="w-4 h-4" aria-hidden="true" />
              <span>Inspect in Intelligence Graph</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenWorkspace('verification')}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-[#5BFF7F] bg-[#39FF14]/10 hover:bg-[#39FF14]/20 border border-[#39FF14]/45 rounded-xl transition-colors"
            >
              <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
              <span>Open Guided Verification</span>
            </button>
          </div>

          <AnalysisResultView
            result={result}
            resultHeadingRef={resultHeadingRef}
            onCheckAnother={handleClear}
            onCopySuccess={() => onNotify('Evidence summary copied to clipboard', 'success')}
          />
        </div>
      )}
    </div>
  );
}
