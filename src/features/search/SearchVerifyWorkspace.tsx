import React, { useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Globe,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import type { ActiveSessionAnalysis, SearchVerifyResult } from '../../shared/types.ts';

interface SearchVerifyWorkspaceProps {
  activeSession?: ActiveSessionAnalysis | null;
  onNotify?: (text: string, tone?: 'info' | 'success') => void;
}

const SEARCH_PRESETS = [
  'RBI official rule on KYC updates and OTP phone calls',
  'CBI or police digital arrest video call notice scam advisory India',
  'India Post official tracking website vs fake customs fee SMS',
  'TRAI official rule on SIM block automated call threats',
];

export function SearchVerifyWorkspace({
  activeSession,
  onNotify,
}: SearchVerifyWorkspaceProps) {
  const [query, setQuery] = useState('');
  const [contextNote, setContextNote] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchVerifyResult | null>(null);

  const handleLoadActiveScan = () => {
    if (!activeSession) return;
    const excerpt = activeSession.rawText.slice(0, 320);
    setQuery(`Check official scam advisories or genuine contact portal for: "${excerpt}"`);
    setContextNote(activeSession.contextNote);
    setError(null);
    onNotify?.('Loaded active scan claim for Search verification', 'info');
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSearching) return;
    if (query.trim().length < 3) {
      setError('Enter at least 3 characters to check via Google Search.');
      return;
    }

    setIsSearching(true);
    setError(null);

    try {
      const response = await fetch('/api/search/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: query.trim(),
          contextNote: contextNote.trim(),
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | SearchVerifyResult
        | { error?: string }
        | null;

      if (!response.ok || !payload || !('answerMarkdown' in payload)) {
        const msg =
          payload && 'error' in payload && typeof payload.error === 'string'
            ? payload.error
            : 'Web verification could not be completed.';
        setError(msg);
        return;
      }

      setResult(payload);
    } catch {
      setError('Network error while contacting Google Search grounding.');
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <span className="text-xs font-semibold tracking-wider text-[#38E8FF]">
          GOOGLE SEARCH GROUNDING · GEMINI 4 HYDROGEN
        </span>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Web Threat &amp; Official Portal Search
        </h1>
        <p className="text-sm sm:text-base text-slate-300 max-w-3xl leading-relaxed">
          Verify suspicious companies, government-circular claims, courier alerts, or investment schemes against live Google Search results with clickable source citations.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {activeSession && (
          <button
            type="button"
            onClick={handleLoadActiveScan}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#39FF14]/12 hover:bg-[#39FF14]/22 border border-[#39FF14]/50 text-[#5BFF7F] transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Verify active scan claim</span>
          </button>
        )}
        {SEARCH_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => {
              setQuery(preset);
              setError(null);
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-900/85 hover:bg-slate-800 border border-[#00D4FF]/25 hover:border-[#00D4FF]/65 text-[#38E8FF] transition-colors"
          >
            {preset}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleVerify}
        className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-4"
      >
        <div className="space-y-2">
          <label htmlFor="search-verify-query" className="block text-sm font-medium text-slate-200">
            Claim, sender name, domain, or official rule to verify
          </label>
          <textarea
            id="search-verify-query"
            rows={3}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g., Does RBI ever freeze bank accounts for KYC over WhatsApp video call?"
            className="w-full rounded-xl bg-[#060C18] border border-[#00D4FF]/25 focus:border-[#39FF14] focus:outline-none px-4 py-3 text-sm text-white placeholder:text-slate-500"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="search-verify-context" className="block text-sm font-medium text-slate-200">
            Optional context note
          </label>
          <input
            id="search-verify-context"
            type="text"
            value={contextNote}
            onChange={(e) => setContextNote(e.target.value)}
            placeholder="e.g., Received SMS from random 10-digit mobile number"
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
            disabled={isSearching}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold text-slate-950 bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] shadow-[0_0_18px_rgba(0,212,255,0.2)] disabled:opacity-60 transition-colors"
          >
            {isSearching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Searching live web sources...</span>
              </>
            ) : (
              <>
                <Search className="w-4 h-4" aria-hidden="true" />
                <span>Verify with Google Search</span>
              </>
            )}
          </button>
        </div>
      </form>

      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#39FF14]">
              <Globe className="w-4 h-4" aria-hidden="true" />
              <span>SEARCH-GROUNDED VERIFICATION SUMMARY</span>
            </div>
            <div className="text-sm text-slate-100 whitespace-pre-wrap leading-relaxed">
              {result.answerMarkdown}
            </div>
            {result.searchQueries.length > 0 && (
              <div className="pt-3 border-t border-[#00D4FF]/25 text-xs text-slate-400">
                <span className="font-semibold text-slate-300">Search queries run: </span>
                {result.searchQueries.join(' · ')}
              </div>
            )}
          </section>

          <aside className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-white">Verified Web Citations</h2>
            {result.sources.length === 0 ? (
              <p className="text-xs text-slate-400">
                No external source URLs were attached to this response.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {result.sources.map((src) => (
                  <li key={src.uri}>
                    <a
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-start justify-between gap-2 p-3 rounded-xl bg-[#060C18] hover:bg-slate-800 border border-[#00D4FF]/25 hover:border-[#39FF14]/45 text-xs text-[#38E8FF] hover:text-[#5BFF7F] transition-colors"
                    >
                      <span className="line-clamp-2 font-medium">{src.title}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
