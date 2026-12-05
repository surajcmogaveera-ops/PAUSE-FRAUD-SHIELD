import React from 'react';
import { ArrowRight, KeyRound, Link2, Shield, ShieldCheck, Siren } from 'lucide-react';

interface HeroSectionProps {
  onJumpToChecker: () => void;
}

const SECURITY_CAPABILITY_INDICATORS = [
  {
    label: 'Credential Protection',
    detail: 'Detects OTP, PIN & password solicitation',
    icon: KeyRound,
    tone: 'green' as const,
    position: 'top-4 left-2 sm:left-4',
  },
  {
    label: 'Impersonation Screening',
    detail: 'Flags coercion & authority pressure',
    icon: Siren,
    tone: 'red' as const,
    position: 'top-16 right-0 sm:right-2',
  },
  {
    label: 'Static URL Inspection',
    detail: 'Zero-fetch address verification',
    icon: Link2,
    tone: 'blue' as const,
    position: 'bottom-6 left-4 sm:left-8',
  },
];

export function HeroSection({ onJumpToChecker }: HeroSectionProps) {
  return (
    <section
      id="top"
      aria-labelledby="hero-heading"
      className="relative pt-4 sm:pt-8 pb-4"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left: Executive Summary & Action Column */}
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2.5 text-xs font-semibold tracking-wider uppercase text-[#38E8FF]">
            <Shield className="w-4 h-4 text-[#39FF14] shrink-0" aria-hidden="true" />
            <span>PAUSE — Pre-Scam Threat Intelligence</span>
          </div>

          <h1
            id="hero-heading"
            className="font-display font-bold text-white tracking-tight leading-[1.1] [text-wrap:balance]"
            style={{ fontSize: 'clamp(2.2rem, 4.2vw, 3.5rem)' }}
          >
            Scams move fast.{' '}
            <span className="bg-gradient-to-r from-[#00D4FF] via-[#38E8FF] to-[#39FF14] bg-clip-text text-transparent">
              Your verification should be deliberate.
            </span>
          </h1>

          <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
            <strong className="text-[#5BFF7F] font-semibold">Pause. Check. Protect.</strong>{' '}
            Prior to clicking links, authorizing payments, or disclosing credentials, conduct an evidence-based assessment of suspicious messages, documents, and calls.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={onJumpToChecker}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 min-h-[48px] text-sm sm:text-base font-semibold text-slate-950 bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] rounded-xl shadow-[0_0_20px_rgba(0,212,255,0.22)] transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              <span>Begin message assessment</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <a
              href="#how-it-works"
              className="inline-flex items-center px-5 py-3.5 min-h-[48px] text-sm sm:text-base font-medium text-[#38E8FF] hover:text-white rounded-xl border border-[#00D4FF]/40 hover:border-[#39FF14]/60 bg-[#081226] hover:bg-[#0D1F3D] transition-colors whitespace-nowrap shrink-0"
            >
              Review methodology
            </a>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-slate-400">
            <span>First-contact threat screening</span>
            <span aria-hidden="true">·</span>
            <span>No registration required</span>
            <span aria-hidden="true">·</span>
            <span>Evidence-grounded guidance</span>
          </div>
        </div>

        {/* Right: Lightweight Tri-Neon Security Seal */}
        <div className="lg:col-span-5" aria-hidden="true">
          <div
            className="relative mx-auto max-w-md h-[320px] sm:h-[360px] rounded-2xl glass-panel border border-[#00D4FF]/30 overflow-hidden shadow-xl shadow-black/50 p-6 flex items-center justify-center"
            style={{
              backgroundImage:
                'radial-gradient(circle at 80% 18%, rgba(0, 212, 255, 0.14), transparent 48%), radial-gradient(circle at 20% 85%, rgba(57, 255, 20, 0.10), transparent 48%)',
            }}
          >
            {/* Concentric verification rings */}
            <div className="relative flex items-center justify-center w-52 h-52 sm:w-60 sm:h-60">
              <div className="absolute inset-0 rounded-full border border-dashed border-[#00D4FF]/40" />
              <div className="absolute inset-5 rounded-full border border-[#39FF14]/35" />
              <div className="absolute inset-11 rounded-full bg-[#071124] border border-[#FF2A5F]/35" />

              {/* Center Shield Seal */}
              <div className="relative z-10 flex flex-col items-center justify-center w-24 h-24 rounded-2xl bg-[#081226] border border-[#39FF14]/55">
                <ShieldCheck className="w-8 h-8 text-[#39FF14]" />
                <span className="mt-1.5 text-[10px] font-semibold tracking-wider text-[#38E8FF] uppercase">
                  PRE-ACTION
                </span>
              </div>
            </div>

            {SECURITY_CAPABILITY_INDICATORS.map((signal) => {
              const Icon = signal.icon;
              const borderClass =
                signal.tone === 'red'
                  ? 'border-[#FF2A5F]/50'
                  : signal.tone === 'green'
                    ? 'border-[#39FF14]/45'
                    : 'border-[#00D4FF]/45';
              const iconBoxClass =
                signal.tone === 'red'
                  ? 'bg-[#FF2A5F]/15 text-[#FF4D79]'
                  : signal.tone === 'green'
                    ? 'bg-[#39FF14]/15 text-[#39FF14]'
                    : 'bg-[#00D4FF]/15 text-[#38E8FF]';

              return (
                <div
                  key={signal.label}
                  className={`absolute ${signal.position} z-20 flex items-center gap-2.5 rounded-xl bg-[#081226] border ${borderClass} px-3 py-2 shadow-md shadow-black/40`}
                >
                  <span
                    className={`inline-flex items-center justify-center w-7 h-7 rounded-lg shrink-0 ${iconBoxClass}`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <div className="leading-tight">
                    <div className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                      {signal.label}
                    </div>
                    <div className="text-[11px] text-slate-400 whitespace-nowrap">
                      {signal.detail}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
