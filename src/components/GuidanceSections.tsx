import React from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Eye,
  Landmark,
  Link2,
  Lock,
  Mail,
  MessageCircle,
  MessageSquare,
  Package,
  PhoneCall,
  ShieldCheck,
} from 'lucide-react';
import { CHANNEL_LABELS, type ChannelType } from '../shared/types.ts';

interface GuidanceSectionsProps {
  onSelectChannelFromLanding: (channel: ChannelType) => void;
  onJumpToChecker: () => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    number: '01.',
    title: 'Submit the received communication',
    description:
      'Select the delivery channel—SMS, WhatsApp, email, web URL, or call notes—and provide the content before responding or clicking.',
  },
  {
    number: '02.',
    title: 'Dual-layer threat evaluation',
    description:
      'PAUSE combines contextual AI analysis with deterministic rules for credential demands, coercion tactics, secrecy clauses, and URL anomalies.',
  },
  {
    number: '03.',
    title: 'Review structured recommendations',
    description:
      'Examine the specific phrases flagged, the actions requested by the sender, precautions to take, and independent verification steps.',
  },
];

const SUPPORTED_CHANNEL_CARDS: {
  channel: ChannelType;
  summary: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}[] = [
  {
    channel: 'sms',
    summary: 'Urgent alerts, account warnings, and unfamiliar sender codes.',
    Icon: MessageSquare,
  },
  {
    channel: 'whatsapp',
    summary: 'Unknown numbers, group invitations, and urgent transfer requests.',
    Icon: MessageCircle,
  },
  {
    channel: 'email',
    summary: 'Compliance notices, invoice attachments, and impersonated support.',
    Icon: Mail,
  },
  {
    channel: 'url',
    summary: 'Shortened links, lookalike brand domains, and raw IP addresses.',
    Icon: Link2,
  },
  {
    channel: 'bank_kyc',
    summary: 'PAN/KYC suspension deadlines, OTP prompts, and card lock notices.',
    Icon: Landmark,
  },
  {
    channel: 'courier',
    summary: 'Parcel clearance charges and customs release payment links.',
    Icon: Package,
  },
  {
    channel: 'job_offer',
    summary: 'Part-time task offers requiring deposits and guaranteed returns.',
    Icon: Briefcase,
  },
  {
    channel: 'call_transcript',
    summary: 'Impersonated legal notices, arrest claims, and isolation demands.',
    Icon: PhoneCall,
  },
];

const PRIVACY_PILLARS = [
  {
    title: 'Zero persistent user profiling',
    description:
      'Submitted messages are screened in real time without constructing user tracking profiles.',
  },
  {
    title: 'Static URL inspection only',
    description:
      'Web addresses are evaluated strictly as text strings—PAUSE never navigates to or opens untrusted links.',
  },
  {
    title: 'Server-side credential isolation',
    description:
      'Model credentials remain protected on the server, and untrusted submissions are isolated from system prompts.',
  },
];

export function GuidanceSections({
  onSelectChannelFromLanding,
  onJumpToChecker,
}: GuidanceSectionsProps) {
  return (
    <div className="space-y-16 pt-4">
      {/* 1. How PAUSE Works */}
      <section id="how-it-works" aria-labelledby="how-it-works-heading" className="space-y-6">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold tracking-wider text-[#38E8FF]">
            HOW PAUSE WORKS
          </span>
          <h2
            id="how-it-works-heading"
            className="mt-1.5 text-2xl sm:text-3xl font-semibold text-white tracking-tight"
          >
            Built for pre-action verification
          </h2>
          <p className="mt-2 text-base text-slate-300 leading-relaxed">
            Most financial loss occurs within minutes of an urgent contact. PAUSE provides an objective assessment prior to any response.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {HOW_IT_WORKS_STEPS.map((step, idx) => (
            <article
              key={step.number}
              className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 space-y-3"
            >
              <span
                className={`block font-mono-tabular text-sm font-semibold ${
                  idx === 1 ? 'text-[#39FF14]' : idx === 2 ? 'text-[#FF5C8A]' : 'text-[#38E8FF]'
                }`}
              >
                {step.number}
              </span>
              <h3 className="text-lg font-semibold text-white">{step.title}</h3>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                {step.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* 2. Supported Scam Channels */}
      <section id="channels" aria-labelledby="channels-heading" className="space-y-6">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold tracking-wider text-[#39FF14]">
            EIGHT SUPPORTED CHANNELS
          </span>
          <h2
            id="channels-heading"
            className="mt-1.5 text-2xl sm:text-3xl font-semibold text-white tracking-tight"
          >
            Assess any first-contact channel
          </h2>
          <p className="mt-2 text-base text-slate-300 leading-relaxed">
            Select a category below to open the screener configured for that communication format.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {SUPPORTED_CHANNEL_CARDS.map((item, idx) => {
            const Icon = item.Icon;
            const tone = idx % 3;
            const iconBox =
              tone === 0
                ? 'bg-[#00D4FF]/12 border-[#00D4FF]/40 text-[#38E8FF]'
                : tone === 1
                  ? 'bg-[#39FF14]/12 border-[#39FF14]/40 text-[#39FF14]'
                  : 'bg-[#FF2A5F]/12 border-[#FF2A5F]/40 text-[#FF5C8A]';
            const cardHover =
              tone === 0
                ? 'hover:border-[#00D4FF]/65'
                : tone === 1
                  ? 'hover:border-[#39FF14]/60'
                  : 'hover:border-[#FF2A5F]/65';
            return (
              <button
                key={item.channel}
                type="button"
                onClick={() => onSelectChannelFromLanding(item.channel)}
                className={`group glass-panel border border-slate-800 ${cardHover} rounded-2xl p-5 text-left transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] flex flex-col justify-between gap-4`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border ${iconBox}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden={true} />
                    </span>
                    <ArrowUpRight
                      className="w-4 h-4 text-slate-500 group-hover:text-[#39FF14] transition-colors"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="text-base font-semibold text-white">
                    {CHANNEL_LABELS[item.channel]}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {item.summary}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Evidence & Privacy Architecture */}
      <section
        aria-labelledby="evidence-privacy-heading"
        className="grid grid-cols-1 lg:grid-cols-2 gap-6"
      >
        <div className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 sm:p-8 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#39FF14]">
            <Eye className="w-4 h-4" aria-hidden="true" />
            <span>EVIDENCE-FIRST METHODOLOGY</span>
          </div>
          <h2
            id="evidence-privacy-heading"
            className="text-xl sm:text-2xl font-semibold text-white tracking-tight"
          >
            Traceable findings over opaque alerts
          </h2>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            PAUSE cites the specific phrases requesting OTPs, secrecy, advance fees, or artificial deadlines and documents why legitimate institutions do not issue such demands.
          </p>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Deterministic safety checks prevent high-risk indicators from being downgraded by manipulative phrasing embedded inside untrusted messages.
          </p>
        </div>

        <div className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#38E8FF]">
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>PRIVACY-FIRST ARCHITECTURE</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Security &amp; data boundaries
          </h3>
          <div className="divide-y divide-[#00D4FF]/15">
            {PRIVACY_PILLARS.map((pillar) => (
              <div key={pillar.title} className="py-3 first:pt-0 last:pb-0">
                <h4 className="text-sm sm:text-base font-semibold text-slate-100">
                  {pillar.title}
                </h4>
                <p className="mt-1 text-sm text-slate-300 leading-relaxed">
                  {pillar.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Scope Limitations */}
      <section
        id="limits"
        aria-labelledby="limits-heading"
        className="glass-panel border border-[#FF2A5F]/35 rounded-2xl p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-3">
            <span className="text-xs font-semibold tracking-wider text-[#FF5C8A]">
              SCOPE &amp; LIMITATIONS
            </span>
            <h2
              id="limits-heading"
              className="text-xl sm:text-2xl font-semibold text-white tracking-tight"
            >
              What PAUSE cannot verify
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              PAUSE is an analytical pre-action screening aid rather than an official banking or law enforcement verification service.
            </p>
          </div>

          <ul className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-300 leading-relaxed">
            <li className="rounded-xl bg-[#070D1B] border border-[#00D4FF]/20 p-4">
              Cannot verify caller IDs, registered telephone numbers, bank ownership, or legal warrants.
            </li>
            <li className="rounded-xl bg-[#070D1B] border border-[#00D4FF]/20 p-4">
              Never loads or probes live websites; URL analysis inspects visible address syntax only.
            </li>
            <li className="rounded-xl bg-[#070D1B] border border-[#00D4FF]/20 p-4">
              Cannot detect synthetic audio or manipulated video from written call transcripts alone.
            </li>
            <li className="rounded-xl bg-[#070D1B] border border-[#00D4FF]/20 p-4">
              An absence of obvious warning signs does not constitute a guarantee of authenticity.
            </li>
          </ul>
        </div>
      </section>

      {/* 5. Closing Call to Action */}
      <section
        aria-labelledby="final-cta-heading"
        className="relative overflow-hidden rounded-2xl glass-panel border border-[#39FF14]/40 p-8 sm:p-10 text-center space-y-5"
      >
        <div className="absolute inset-0 bg-gradient-to-r from-[#00D4FF]/10 via-transparent to-[#39FF14]/10 pointer-events-none" />
        <div className="relative z-10 max-w-2xl mx-auto space-y-4">
          <h2
            id="final-cta-heading"
            className="text-2xl sm:text-3xl font-bold text-white tracking-tight [text-wrap:balance]"
          >
            Pause. Check. Protect.
          </h2>
          <p className="text-base text-slate-300 leading-relaxed">
            Review suspicious messages, links, documents, or payment requests before taking any irreversible action.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onJumpToChecker}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 min-h-[48px] text-sm sm:text-base font-semibold text-slate-950 bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] rounded-xl shadow-[0_0_20px_rgba(0,212,255,0.22)] transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98]"
            >
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              <span>Begin message assessment</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
