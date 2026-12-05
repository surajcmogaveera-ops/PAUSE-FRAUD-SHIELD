import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Send,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  MAX_DOCUMENT_BYTES,
  type AllowedDocumentMime,
  type DocumentAnalysisResult,
  type DocumentQuestionResult,
} from '../../shared/types.ts';

interface SelectedDocFile {
  fileName: string;
  mimeType: AllowedDocumentMime;
  byteSize: number;
  base64Data: string;
}

interface QaEntry {
  id: string;
  question: string;
  answer: string;
}

const MIME_BY_EXTENSION: Record<string, AllowedDocumentMime> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

function resolveDocumentMime(file: File): AllowedDocumentMime | null {
  if ((ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
    return file.type as AllowedDocumentMime;
  }
  const lower = file.name.toLowerCase();
  for (const [ext, mime] of Object.entries(MIME_BY_EXTENSION)) {
    if (lower.endsWith(ext)) return mime;
  }
  return null;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentAnalyzerWorkspace() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<SelectedDocFile | null>(null);
  const [focusQuestion, setFocusQuestion] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DocumentAnalysisResult | null>(null);

  const [qaInput, setQaInput] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [qaHistory, setQaHistory] = useState<QaEntry[]>([]);

  const handleFilePicked = (file: File | null | undefined) => {
    if (!file) return;
    setError(null);
    setResult(null);
    setQaHistory([]);
    setQaError(null);

    const mimeType = resolveDocumentMime(file);
    if (!mimeType) {
      setError('Unsupported file format. Please choose a PDF, DOCX, XLSX, or PPTX file.');
      return;
    }
    if (file.size === 0) {
      setError('Selected document appears to be empty.');
      return;
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      setError('Document exceeds the 10 MB size limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      if (!base64Data) {
        setError('Could not read the selected file bytes.');
        return;
      }
      setSelectedFile({
        fileName: file.name,
        mimeType,
        byteSize: file.size,
        base64Data,
      });
    };
    reader.onerror = () => {
      setError('Failed to read the file locally in your browser.');
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAnalyzing) return;
    if (!selectedFile) {
      setError('Please select a PDF, DOCX, XLSX, or PPTX file first.');
      return;
    }

    setIsAnalyzing(true);
    setError(null);

    try {
      const response = await fetch('/api/documents/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: selectedFile.fileName,
          mimeType: selectedFile.mimeType,
          base64Data: selectedFile.base64Data,
          focusQuestion: focusQuestion.trim(),
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | DocumentAnalysisResult
        | { error?: string }
        | null;

      if (!response.ok || !payload || !('executiveSummary' in payload)) {
        const msg =
          payload && 'error' in payload && typeof payload.error === 'string'
            ? payload.error
            : 'Document analysis could not be completed.';
        setError(msg);
        return;
      }

      setResult(payload);
    } catch {
      setError('Network error while analyzing document.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (qaLoading || !selectedFile) return;
    if (!qaInput.trim()) {
      setQaError('Enter a question about this document.');
      return;
    }

    setQaLoading(true);
    setQaError(null);
    const questionText = qaInput.trim();

    try {
      const response = await fetch('/api/documents/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: selectedFile.fileName,
          mimeType: selectedFile.mimeType,
          base64Data: selectedFile.base64Data,
          question: questionText,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | DocumentQuestionResult
        | { error?: string }
        | null;

      if (!response.ok || !payload || !('answer' in payload)) {
        const msg =
          payload && 'error' in payload && typeof payload.error === 'string'
            ? payload.error
            : 'Could not answer your question about the document.';
        setQaError(msg);
        return;
      }

      setQaHistory((prev) => [
        ...prev,
        { id: String(Date.now()), question: questionText, answer: payload.answer },
      ]);
      setQaInput('');
    } catch {
      setQaError('Network error while querying the uploaded document.');
    } finally {
      setQaLoading(false);
    }
  };

  const riskStyles =
    result?.riskLevel === 'HIGH'
      ? 'bg-red-500/12 border-[#FF2A5F]/55 text-red-100'
      : result?.riskLevel === 'NEEDS_CAUTION'
        ? 'bg-amber-500/12 border-amber-400/50 text-amber-100'
        : 'bg-emerald-500/10 border-[#39FF14]/45 text-emerald-100';

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <span className="text-xs font-semibold tracking-wider text-[#38E8FF]">
          DOCUMENT &amp; FILE THREAT INTEL · GEMINI 4 HYDROGEN
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Document &amp; Attachment Analyzer
        </h1>
        <p className="text-sm sm:text-base text-slate-300 max-w-3xl leading-relaxed">
          Inspect suspicious PDF court notices, fake appointment letters (.docx), salary spreadsheets (.xlsx), or pitch decks (.pptx) for scam red flags before acting.
        </p>
      </div>

      <form
        onSubmit={handleAnalyze}
        className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-5"
      >
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFilePicked(e.dataTransfer.files?.[0]);
          }}
          className="rounded-2xl border-2 border-dashed border-[#00D4FF]/25 hover:border-[#39FF14]/45 bg-[#060C18]/80 p-6 text-center transition-colors"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.xlsx,.pptx"
            onChange={(e) => handleFilePicked(e.target.files?.[0])}
            className="sr-only"
            id="doc-file-upload"
          />
          <Upload className="w-8 h-8 text-[#38E8FF] mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm font-medium text-white">
            Drop a PDF, DOCX, XLSX, or PPTX file here (max 10 MB)
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Validated strictly on magic-byte signatures before review.
          </p>
          <div className="mt-4">
            <label
              htmlFor="doc-file-upload"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-[#00D4FF]/25 text-[#38E8FF] cursor-pointer transition-colors"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{selectedFile ? 'Choose a different file' : 'Select document'}</span>
            </label>
          </div>
          {selectedFile && (
            <p className="mt-3 text-xs text-[#39FF14] font-medium">
              Ready: {selectedFile.fileName} ({formatFileSize(selectedFile.byteSize)})
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="doc-focus" className="block text-sm font-medium text-slate-200">
            Specific claim or clause to check (Optional)
          </label>
          <input
            id="doc-focus"
            type="text"
            value={focusQuestion}
            onChange={(e) => setFocusQuestion(e.target.value)}
            placeholder="e.g., Does this tax notice match official payment rules or demand a personal UPI transfer?"
            className="w-full rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] focus:outline-none px-4 py-2.5 text-sm text-white placeholder:text-slate-500"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 p-4 rounded-xl bg-[#FF2A5F]/12 border border-[#FF2A5F]/55 text-[#FFD6DF] text-sm"
          >
            <AlertCircle className="w-4 h-4 text-[#FF5C8A] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isAnalyzing || !selectedFile}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-slate-950 bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] shadow-[0_0_18px_rgba(0,212,255,0.2)] disabled:opacity-50 transition-colors"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Inspecting document...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Analyze Document</span>
              </>
            )}
          </button>
        </div>
      </form>

      {result && (
        <div className="space-y-6">
          <section className={`rounded-2xl border p-6 space-y-3 ${riskStyles}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider">
                {result.documentType} · Confidence: {result.confidence}
              </span>
              <span className="text-xs font-mono-tabular">
                {result.fileName} ({formatFileSize(result.byteSize)})
              </span>
            </div>
            <h2 className="text-xl font-bold text-white">
              Risk Assessment: {result.riskLevel.replace(/_/g, ' ')}
            </h2>
            <p className="text-sm leading-relaxed">{result.executiveSummary}</p>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-semibold text-white">Key Findings &amp; Red Flags</h2>
              {result.redFlags.length === 0 ? (
                <p className="text-sm text-slate-300">No explicit scam red flags extracted.</p>
              ) : (
                <ul className="space-y-3">
                  {result.redFlags.map((flag, idx) => (
                    <li
                      key={idx}
                      className="p-3.5 rounded-xl bg-[#060C18] border border-[#00D4FF]/25 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                          <span>{flag.claim}</span>
                        </span>
                        <span className="text-[11px] font-semibold text-amber-300 shrink-0">
                          {flag.severity}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{flag.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-5">
              <div className="space-y-2.5">
                <h2 className="text-lg font-semibold text-white">Document Key Points</h2>
                <ul className="space-y-1.5 text-sm text-slate-300 list-disc pl-5">
                  {result.keyPoints.map((pt, idx) => (
                    <li key={idx}>{pt}</li>
                  ))}
                </ul>
              </div>

              {result.requestedActions.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-amber-200">
                    What this file asks you to do
                  </h3>
                  <ul className="space-y-1 text-xs text-slate-300 list-disc pl-5">
                    {result.requestedActions.map((act, idx) => (
                      <li key={idx}>{act}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#39FF14]">Recommended safe steps</h3>
                <ul className="space-y-1.5 text-xs text-slate-200">
                  {result.safeNextSteps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-[#39FF14] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>

          {/* Grounded Follow-up Document Q&A */}
          <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-white">Ask a Question About This Document</h2>

            {qaHistory.length > 0 && (
              <div className="space-y-3">
                {qaHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-[#060C18] border border-[#00D4FF]/25 space-y-2"
                  >
                    <p className="text-xs font-semibold text-[#38E8FF]">Q: {item.question}</p>
                    <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {item.answer}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAskQuestion} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={qaInput}
                onChange={(e) => setQaInput(e.target.value)}
                placeholder="Ask about specific amounts, bank details, deadlines, or clauses inside this file..."
                className="flex-1 rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] focus:outline-none px-4 py-2.5 text-sm text-white placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={qaLoading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-700 border border-[#00D4FF]/25 text-[#38E8FF] disabled:opacity-50 transition-colors"
              >
                {qaLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Ask</span>
              </button>
            </form>

            {qaError && (
              <p role="alert" className="text-xs text-[#FF5C8A]">
                {qaError}
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
