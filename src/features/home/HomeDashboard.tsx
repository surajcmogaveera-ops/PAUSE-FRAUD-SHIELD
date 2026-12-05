import React from 'react';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Box,
  ClipboardCheck,
  FileSearch,
  Globe,
  Image as ImageIcon,
  IndianRupee,
  MessageSquareWarning,
  MessagesSquare,
  Network,
  Scale,
} from 'lucide-react';
import { HeroSection } from '../../components/HeroSection.tsx';
import { GuidanceSections } from '../../components/GuidanceSections.tsx';
import type { ActiveSessionAnalysis, ChannelType, WorkspaceId } from '../../shared/types.ts';

interface HomeDashboardProps {
  onSelectWorkspace: (id: WorkspaceId) => void;
  onSelectChannelForMessage: (channel: ChannelType) => void;
  activeSession?: ActiveSessionAnalysis | null;
}

const SUITE_CAPABILITIES: {
  id: WorkspaceId;
  title: string;
  description: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}[] = [
  {
    id: 'message',
    title: 'Message & Link Screener',
    description: 'Check SMS, WhatsApp, emails, URLs, bank/KYC alerts, and call notes across 8 channels.',
    Icon: MessageSquareWarning,
  },
  {
    id: 'multimodal',
    title: 'Screenshot & QR Intelligence',
    description: 'Upload PNG, JPEG, or WebP screenshots. Extracts text and decodes QR payloads locally.',
    Icon: ImageIcon,
  },
  {
    id: 'conversation',
    title: 'Conversation Timeline Engine',
    description: 'Spot multi-message escalation from polite greeting to secrecy and financial pressure.',
    Icon: MessagesSquare,
  },
  {
    id: 'upi',
    title: 'Indian UPI & Payment Safety',
    description: 'Inspect UPI links, collect requests, refund traps, and QR PIN demands safely.',
    Icon: IndianRupee,
  },
  {
    id: 'decisions',
    title: 'Calibrated Decision Scorer',
    description: 'Score messages across calibrated yes/no gates, scam categories, and a 0–4 severity rubric.',
    Icon: Scale,
  },
  {
    id: 'documents',
    title: 'Document & Attachment Intel',
    description: 'Inspect PDF, DOCX, XLSX, and PPTX notices for fake demands and ask grounded questions.',
    Icon: FileSearch,
  },
  {
    id: 'search',
    title: 'Web Threat & Portal Search',
    description: 'Verify suspicious claims and official customer-care portals with live Google Search.',
    Icon: Globe,
  },
  {
    id: 'advisor',
    title: 'Unified Scam Advisor',
    description: 'Chat multi-turn or talk in real time via Gemini 4 Live Voice during stressful calls.',
    Icon: Bot,
  },
  {
    id: 'topology3d',
    title: '3D Threat Topology Map',
    description: 'Explore evidence phrases, tactics, and safe next steps in an interactive 3D shield scene.',
    Icon: Box,
  },
  {
    id: 'graph',
    title: 'Explainable Intelligence Graph',
    description: 'Trace how observed phrases, tactics, and URLs connect to the final risk decision.',
    Icon: Network,
  },
  {
    id: 'verification',
    title: 'Guided Verification Assistant',
    description: 'Follow a step-by-step independent safety checklist tailored to the sender claim.',
    Icon: ClipboardCheck,
  },
  {
    id: 'evaluation',
    title: 'Live Evaluation Lab',
    description: 'Run the benchmark suite against live Gemini analysis and inspect accuracy metrics.',
    Icon: BarChart3,
  },
];

export function HomeDashboard({
  onSelectWorkspace,
  onSelectChannelForMessage,
}: HomeDashboardProps) {
  return (
    <div className="space-y-14">
      <HeroSection onJumpToChecker={() => onSelectWorkspace('message')} />

      {/* Operational Workspaces Grid */}
      <section aria-labelledby="workspaces-hub-heading" className="space-y-6">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold tracking-wider text-[#38E8FF]">
            OPERATIONAL WORKSPACES
          </span>
          <h2
            id="workspaces-hub-heading"
            className="mt-1.5 text-2xl sm:text-3xl font-semibold text-white tracking-tight"
          >
            Select a threat analysis workspace
          </h2>
          <p className="mt-2 text-base text-slate-300 leading-relaxed">
            Findings automatically synchronize across the Threat Map, Guided Verification, Decision Scorer, and Scam Advisor.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {SUITE_CAPABILITIES.map((cap, idx) => {
            const Icon = cap.Icon;
            const tone = idx % 3;
            const iconStyle =
              tone === 0
                ? 'bg-[#00D4FF]/12 border-[#00D4FF]/40 text-[#38E8FF]'
                : tone === 1
                  ? 'bg-[#39FF14]/12 border-[#39FF14]/40 text-[#39FF14]'
                  : 'bg-[#FF2A5F]/12 border-[#FF2A5F]/40 text-[#FF5C8A]';
            const cardBorder =
              tone === 0
                ? 'border-[#00D4FF]/25 hover:border-[#00D4FF]/65'
                : tone === 1
                  ? 'border-[#39FF14]/20 hover:border-[#39FF14]/60'
                  : 'border-[#FF2A5F]/25 hover:border-[#FF2A5F]/65';
            return (
              <button
                key={cap.id}
                type="button"
                onClick={() => onSelectWorkspace(cap.id)}
                className={`group glass-panel border ${cardBorder} rounded-2xl p-6 text-left flex flex-col justify-between gap-4 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98]`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center justify-center w-10 h-10 rounded-xl border ${iconStyle}`}
                    >
                      <Icon className="w-5 h-5" aria-hidden={true} />
                    </span>
                    <ArrowRight
                      className="w-4 h-4 text-slate-500 group-hover:text-[#39FF14] transition-colors"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="text-lg font-semibold text-white">{cap.title}</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">{cap.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <GuidanceSections
        onSelectChannelFromLanding={onSelectChannelForMessage}
        onJumpToChecker={() => onSelectWorkspace('message')}
      />
    </div>
  );
}
