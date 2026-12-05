import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ClipboardCheck,
  ImagePlus,
  Loader2,
  Network,
  QrCode,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AnalysisResultView } from '../../components/AnalysisResultView.tsx';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  CHANNEL_LABELS,
  CHANNEL_OPTIONS,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_FILES,
  MultimodalAnalysisResultSchema,
  type ActiveSessionAnalysis,
  type AllowedImageMime,
  type ChannelType,
  type MultimodalAnalysisResult,
  type WorkspaceId,
} from '../../shared/types.ts';

interface PendingImageFile {
  id: string;
  file: File;
  mimeType: AllowedImageMime;
  previewUrl: string;
  base64Data: string;
  clientQrPayloads: string[];
  width?: number;
  height?: number;
}

interface MultimodalWorkspaceProps {
  onAnalysisComplete: (session: ActiveSessionAnalysis) => void;
  onOpenWorkspace: (id: WorkspaceId) => void;
  onNotify: (text: string, tone?: 'info' | 'success') => void;
}

const ORIGIN_LABELS: Record<string, string> = {
  text: 'Pasted text',
  screenshot: 'Screenshot OCR',
  qr_code: 'Decoded QR code',
  safety_check: 'Safety rule',
};

async function decodeFileInBrowser(file: File): Promise<{
  base64Data: string;
  clientQrPayloads: string[];
  width: number;
  height: number;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const base64Data = btoa(binary);

  // Use offscreen canvas to read image dimensions and decode QR locally (supports WebP/PNG/JPEG)
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image file'));
      el.src = objectUrl;
    });

    const width = img.naturalWidth;
    const height = img.naturalHeight;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1400 / Math.max(width, height, 1));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    const clientQrPayloads: string[] = [];

    if (ctx) {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const runJsQr =
        (jsQR as unknown as { default?: typeof jsQR }).default ?? jsQR;
      const qr = runJsQr(imageData.data, canvas.width, canvas.height);
      if (qr?.data) {
        clientQrPayloads.push(qr.data.trim().slice(0, 2000));
      }
    }

    return { base64Data, clientQrPayloads, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function MultimodalWorkspace({
  onAnalysisComplete,
  onOpenWorkspace,
  onNotify,
}: MultimodalWorkspaceProps) {
  const [channel, setChannel] = useState<ChannelType>('whatsapp');
  const [textContent, setTextContent] = useState('');
  const [contextNote, setContextNote] = useState('');
  const [files, setFiles] = useState<PendingImageFile[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<MultimodalAnalysisResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const filesRef = useRef<PendingImageFile[]>([]);
  filesRef.current = files;

  useEffect(() => {
    return () => {
      for (const item of filesRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);

    const remainingSlots = MAX_IMAGE_FILES - files.length;
    if (remainingSlots <= 0) {
      setUploadError(`Maximum ${MAX_IMAGE_FILES} images allowed per analysis.`);
      return;
    }

    const candidates = Array.from(fileList).slice(0, remainingSlots);
    const added: PendingImageFile[] = [];

    for (const file of candidates) {
      if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as AllowedImageMime)) {
        setUploadError(`Unsupported file "${file.name}". Please upload PNG, JPEG, or WebP images only.`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setUploadError(`"${file.name}" exceeds the 4 MB image size limit.`);
        continue;
      }

      try {
        const decoded = await decodeFileInBrowser(file);
        const previewUrl = URL.createObjectURL(file);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          mimeType: file.type as AllowedImageMime,
          previewUrl,
          base64Data: decoded.base64Data,
          clientQrPayloads: decoded.clientQrPayloads,
          width: decoded.width,
          height: decoded.height,
        });
      } catch {
        setUploadError(`Could not read "${file.name}" as a valid image.`);
      }
    }

    if (added.length > 0) {
      setFiles((prev) => [...prev, ...added]);
      onNotify(`Added ${added.length} image(s) for screening`, 'info');
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeFile = (id: string) => {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  };

  const resetAll = () => {
    for (const item of files) URL.revokeObjectURL(item.previewUrl);
    setFiles([]);
    setTextContent('');
    setContextNote('');
    setUploadError(null);
    setResult(null);
  };

  const loadSyntheticQrSample = async () => {
    // Generate a clean synthetic screenshot-style canvas PNG with scam text so evaluators can demo multimodal immediately
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, 640, 360);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(28, 28, 584, 304);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('WhatsApp Support Alert', 52, 76);
    ctx.fillStyle = '#FCA5A5';
    ctx.font = '18px sans-serif';
    ctx.fillText('Your KYC expires in 1 hour. Share your OTP or', 52, 130);
    ctx.fillText('install AnyDesk QuickSupport to avoid block.', 52, 160);
    ctx.fillStyle = '#93C5FD';
    ctx.fillText('http://sbi-kyc-help.xyz/verify', 52, 210);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '14px sans-serif';
    ctx.fillText('Synthetic demo screenshot generated locally in browser', 52, 290);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    if (!blob) return;

    const demoFile = new File([blob], 'demo_scam_screenshot.png', { type: 'image/png' });
    const decoded = await decodeFileInBrowser(demoFile);
    const previewUrl = URL.createObjectURL(demoFile);

    resetAll();
    setFiles([
      {
        id: `demo-${Date.now()}`,
        file: demoFile,
        mimeType: 'image/png',
        previewUrl,
        base64Data: decoded.base64Data,
        clientQrPayloads: [],
        width: decoded.width,
        height: decoded.height,
      },
    ]);
    setTextContent('Support told me to follow instructions in this screenshot urgently.');
    setContextNote('Unknown WhatsApp business account claiming bank support');
    onNotify('Generated synthetic scam screenshot for multimodal demo', 'info');
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAnalyzing) return;

    if (!textContent.trim() && files.length === 0) {
      setUploadError('Please upload a screenshot/QR image or paste suspicious text.');
      return;
    }

    setUploadError(null);
    setResult(null);
    setIsAnalyzing(true);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 28000);

    try {
      const response = await fetch('/api/analyze/multimodal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          textContent: textContent.trim(),
          contextNote: contextNote.trim(),
          images: files.map((f) => ({
            name: f.file.name,
            mimeType: f.mimeType,
            base64Data: f.base64Data,
            clientQrPayloads: f.clientQrPayloads,
          })),
        }),
        signal: controller.signal,
      });

      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const msg =
          payload &&
          typeof payload === 'object' &&
          'error' in payload &&
          typeof (payload as { error?: unknown }).error === 'string'
            ? (payload as { error: string }).error
            : 'Multimodal check could not be completed.';
        setUploadError(msg);
        return;
      }

      const parsed = MultimodalAnalysisResultSchema.safeParse(payload);
      if (!parsed.success) {
        setUploadError('Unexpected response format from multimodal analyzer.');
        return;
      }

      setResult(parsed.data);
      onAnalysisComplete({
        workspaceOrigin: 'multimodal',
        title: `Multi-modal check (${files.length} image${files.length === 1 ? '' : 's'})`,
        channel,
        rawText: [
          textContent.trim(),
          ...parsed.data.file_extractions.map((f) => f.extractedText),
          ...parsed.data.file_extractions.flatMap((f) => f.qrPayloads),
        ]
          .filter(Boolean)
          .join('\n'),
        contextNote: contextNote.trim(),
        result: parsed.data,
        multimodal: parsed.data,
      });

      window.requestAnimationFrame(() => {
        resultHeadingRef.current?.focus();
      });
    } catch {
      setUploadError('Network timeout or connection issue during multimodal check.');
    } finally {
      window.clearTimeout(timer);
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-[#00D4FF]/25">
          <div>
            <span className="text-xs font-semibold tracking-wider text-[#38E8FF]">
              SYSTEM 1 · MULTI-MODAL SCAM INTELLIGENCE
            </span>
            <h1 className="mt-1 text-2xl sm:text-3xl font-semibold text-white tracking-tight">
              Screenshot, QR Code &amp; Text Correlation
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              Upload up to 3 screenshots or QR images (PNG, JPEG, WebP). PAUSE extracts visible text, decodes QR payloads locally without visiting links, and cross-checks every source.
            </p>
          </div>

          <button
            type="button"
            onClick={loadSyntheticQrSample}
            disabled={isAnalyzing}
            className="px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-medium text-[#5BFF7F] bg-blue-500/10 hover:bg-blue-500/20 border border-[#39FF14]/45 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            Generate demo screenshot
          </button>
        </div>

        <form onSubmit={handleAnalyze} className="space-y-6">
          {/* Channel selector */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="mm-channel" className="block text-sm font-semibold text-slate-100 mb-2">
                Source channel
              </label>
              <select
                id="mm-channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value as ChannelType)}
                className="w-full min-h-[46px] rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] px-3.5 text-sm sm:text-base text-slate-100"
              >
                {CHANNEL_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {CHANNEL_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mm-context" className="block text-sm font-semibold text-slate-100 mb-2">
                Sender context (Optional)
              </label>
              <input
                id="mm-context"
                type="text"
                value={contextNote}
                onChange={(e) => setContextNote(e.target.value)}
                placeholder="Example: Stranger sent this QR code for a refund"
                className="w-full min-h-[46px] rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] px-4 text-sm sm:text-base text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Image Upload Zone */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-slate-100">
                Screenshots or QR images ({files.length} / {MAX_IMAGE_FILES})
              </span>
              <span className="text-xs text-slate-400">
                PNG, JPEG, WebP · Max 4 MB each · Never stored
              </span>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFilesSelected(e.dataTransfer.files);
              }}
              className="rounded-xl border border-dashed border-[#00D4FF]/25 hover:border-[#39FF14]/70 bg-[#060C18]/85 p-6 text-center transition-colors"
            >
              <input
                ref={fileInputRef}
                id="mm-file-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={(e) => void handleFilesSelected(e.target.files)}
                className="sr-only"
              />
              <label
                htmlFor="mm-file-upload"
                className="inline-flex flex-col items-center gap-2 cursor-pointer"
              >
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-gradient-to-br from-[#00D4FF]/15 to-[#39FF14]/15 border border-[#00D4FF]/40 text-[#39FF14]">
                  <ImagePlus className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-white">
                  Choose screenshots or QR images, or drag &amp; drop here
                </span>
                <span className="text-xs text-slate-400">
                  Magic-byte signature and pixel bounds are verified safely before processing
                </span>
              </label>
            </div>

            {/* Image Previews */}
            {files.length > 0 && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                {files.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 overflow-hidden flex flex-col"
                  >
                    <div className="h-36 bg-black/40 flex items-center justify-center overflow-hidden">
                      <img
                        src={item.previewUrl}
                        alt={`Preview of ${item.file.name}`}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="text-xs font-medium text-white truncate">{item.file.name}</p>
                        <p className="font-mono-tabular text-[11px] text-slate-400">
                          {item.width}×{item.height} · {Math.round(item.file.size / 1024)} KB
                        </p>
                        {item.clientQrPayloads.length > 0 && (
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#39FF14]">
                            <QrCode className="w-3 h-3" aria-hidden="true" />
                            <span>Local QR detected</span>
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFile(item.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF5C8A] hover:text-red-200 self-start pt-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional related text */}
          <div>
            <label htmlFor="mm-text" className="block text-sm font-semibold text-slate-100 mb-2">
              Related message or captions (Optional if images uploaded)
            </label>
            <textarea
              id="mm-text"
              rows={4}
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              placeholder="Paste any accompanying text message or what the sender told you to do with the image/QR..."
              className="w-full rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] px-4 py-3 text-sm sm:text-base text-slate-100 placeholder:text-slate-500"
            />
          </div>

          {uploadError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl bg-red-950/60 border border-[#FF2A5F]/55 px-4 py-3 text-sm text-red-100"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{uploadError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <motion.button
              type="submit"
              disabled={isAnalyzing}
              whileTap={isAnalyzing ? undefined : { scale: 0.98 }}
              className="inline-flex items-center gap-2.5 px-6 py-3 min-h-[48px] rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] disabled:opacity-60 text-slate-950 text-base font-semibold shadow-sm shadow-black/25 transition-colors"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span>Analyzing evidence...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                  <span>Analyze multimodal evidence</span>
                </>
              )}
            </motion.button>

            {(files.length > 0 || textContent.trim()) && (
              <button
                type="button"
                onClick={resetAll}
                disabled={isAnalyzing}
                className="px-4 py-3 min-h-[48px] text-sm font-medium text-slate-200 bg-slate-900/80 hover:bg-slate-800 border border-[#00D4FF]/25 rounded-xl"
              >
                Clear all
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Multimodal Results */}
      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Cross-workspace actions */}
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => onOpenWorkspace('graph')}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-[#38E8FF] bg-[#00D4FF]/10 hover:bg-[#00D4FF]/20 border border-[#00D4FF]/25 rounded-xl"
              >
                <Network className="w-4 h-4" aria-hidden="true" />
                <span>Inspect in Intelligence Graph</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkspace('verification')}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-[#5BFF7F] bg-blue-500/10 hover:bg-blue-500/20 border border-[#39FF14]/45 rounded-xl"
              >
                <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                <span>Open Guided Verification</span>
              </button>
            </div>

            {/* Per-file Extraction & Correlated Evidence */}
            {(result.file_extractions.length > 0 ||
              result.conflicting_signals.length > 0 ||
              result.supporting_signals.length > 0) && (
              <section className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-5">
                <h2 className="text-lg font-semibold text-white">
                  Evidence correlation across uploaded files &amp; text
                </h2>

                {result.conflicting_signals.length > 0 && (
                  <div className="rounded-xl bg-red-950/40 border border-red-400/45 p-4 space-y-1.5">
                    <h3 className="text-sm font-semibold text-red-200">
                      Conflicting claim detected
                    </h3>
                    {result.conflicting_signals.map((sig, i) => (
                      <p key={i} className="text-sm text-red-100">{sig}</p>
                    ))}
                  </div>
                )}

                {result.supporting_signals.length > 0 && (
                  <div className="rounded-xl bg-[#04182E]/65 border border-[#00D4FF]/25 p-4 space-y-1">
                    <h3 className="text-sm font-semibold text-[#38E8FF]">Corroborated signals</h3>
                    {result.supporting_signals.map((sig, i) => (
                      <p key={i} className="text-sm text-slate-200">{sig}</p>
                    ))}
                  </div>
                )}

                {result.correlated_findings.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-slate-200">
                      Deduplicated findings by original source
                    </h3>
                    <div className="divide-y divide-[#00D4FF]/15 rounded-xl border border-[#00D4FF]/25 bg-[#060C18]">
                      {result.correlated_findings.map((item, idx) => (
                        <div key={idx} className="p-4 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-white">{item.pattern}</span>
                            <span className="text-xs text-[#39FF14]">
                              Sources: {item.sources.map((s) => ORIGIN_LABELS[s] ?? s).join(' · ')}
                            </span>
                          </div>
                          <p className="font-mono-tabular text-xs text-slate-300">
                            &ldquo;{item.evidence}&rdquo;
                          </p>
                          <p className="text-xs sm:text-sm text-slate-300">{item.explanation}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {result.file_extractions.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {result.file_extractions.map((ext, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-[#060C18] border border-[#00D4FF]/25 p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-white truncate">
                            {ext.fileName}
                          </span>
                          <span className="font-mono-tabular text-xs text-slate-400 shrink-0">
                            {ext.width}×{ext.height}
                          </span>
                        </div>
                        {ext.qrPayloads.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-xs font-semibold text-[#39FF14]">
                              Decoded QR payload ({ext.qrDecodeMethod.replace(/_/g, ' ')}):
                            </span>
                            {ext.qrPayloads.map((q, qi) => (
                              <p
                                key={qi}
                                className="font-mono-tabular text-xs text-slate-200 bg-[#060C18] border border-[#00D4FF]/25 rounded-lg px-3 py-2 break-all"
                              >
                                {q}
                              </p>
                            ))}
                          </div>
                        )}
                        {ext.extractedText && (
                          <div>
                            <span className="text-xs font-semibold text-[#38E8FF]">
                              Extracted screenshot text:
                            </span>
                            <p className="mt-1 text-xs text-slate-300 bg-[#060C18] border border-[#00D4FF]/25 rounded-lg px-3 py-2 whitespace-pre-wrap break-words">
                              {ext.extractedText}
                            </p>
                          </div>
                        )}
                        {ext.ocrUncertainty && (
                          <p className="text-xs text-amber-200">
                            OCR note: {ext.ocrUncertainty}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            <AnalysisResultView
              result={result}
              resultHeadingRef={resultHeadingRef}
              onCheckAnother={resetAll}
              onCopySuccess={() => onNotify('Multimodal evidence summary copied', 'success')}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
