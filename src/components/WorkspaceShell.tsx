import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  Bot,
  ClipboardCheck,
  ExternalLink,
  Home,
  IndianRupee,
  Menu,
  Network,
  PhoneCall,
  Shield,
  ShieldCheck,
  Siren,
  X,
} from 'lucide-react';
import type { ActiveSessionAnalysis, WorkspaceId } from '../shared/types.ts';

export interface WorkspaceNavItem {
  id: WorkspaceId;
  label: string;
  shortDesc: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

export const WORKSPACE_NAV_ITEMS: WorkspaceNavItem[] = [
  { id: 'home', label: 'Home Dashboard', shortDesc: 'Overview & launch', Icon: Home },
  {
    id: 'message',
    label: 'Scam Screener',
    shortDesc: 'Messages, QR, Chat & Docs',
    Icon: ShieldCheck,
  },
  {
    id: 'upi',
    label: 'UPI & Payment Safety',
    shortDesc: 'Collect, QR & PIN guard',
    Icon: IndianRupee,
  },
  {
    id: 'graph',
    label: 'Threat Map & Graph',
    shortDesc: '2D Graph & 3D Topology',
    Icon: Network,
  },
  {
    id: 'verification',
    label: 'Verify & Score',
    shortDesc: 'Checklist, Search & Decision',
    Icon: ClipboardCheck,
  },
  { id: 'advisor', label: 'Scam Advisor', shortDesc: 'Chat & Live Voice', Icon: Bot },
  { id: 'evaluation', label: 'Evaluation Lab', shortDesc: 'Live Gemini benchmark', Icon: BarChart3 },
];

export function resolveSidebarWorkspaceId(id: WorkspaceId): WorkspaceId {
  if (id === 'multimodal' || id === 'conversation' || id === 'documents') {
    return 'message';
  }
  if (id === 'topology3d') {
    return 'graph';
  }
  if (id === 'search' || id === 'decisions') {
    return 'verification';
  }
  return id;
}

interface WorkspaceShellProps {
  activeWorkspace: WorkspaceId;
  onSelectWorkspace: (id: WorkspaceId) => void;
  activeSession: ActiveSessionAnalysis | null;
  onResetSession?: () => void;
  children: React.ReactNode;
}

function EmergencyReportingPanel() {
  return (
    <div className="p-3.5 border-t border-[#FF2A5F]/30 bg-[#080D1B] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#FF6B8B] uppercase">
          <Siren className="w-3.5 h-3.5 text-[#FF2A5F] shrink-0" aria-hidden="true" />
          <span>Cybercrime Help</span>
        </span>
        <span className="text-[10px] font-semibold text-[#FF6B8B] uppercase tracking-wide">
          24×7 Official
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <a
          href="tel:1930"
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-lg bg-[#FF2A5F]/15 hover:bg-[#FF2A5F]/25 border border-[#FF2A5F]/65 text-[#FFD6DF] text-xs font-semibold shadow-[0_0_14px_rgba(255,42,95,0.18)] transition-colors whitespace-nowrap"
        >
          <PhoneCall className="w-3.5 h-3.5 text-[#FF4D79] shrink-0" aria-hidden="true" />
          <span>Call 1930</span>
        </a>
        <a
          href="https://cybercrime.gov.in"
          target="_blank"
          rel="noopener noreferrer"
          title="Report at cybercrime.gov.in"
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[38px] rounded-lg bg-[#00D4FF]/10 hover:bg-[#00D4FF]/20 border border-[#00D4FF]/45 text-[#38E8FF] hover:text-white text-xs font-semibold transition-colors whitespace-nowrap"
        >
          <span>Report Online</span>
          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

export function WorkspaceShell({
  activeWorkspace,
  onSelectWorkspace,
  activeSession,
  children,
}: WorkspaceShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen]);

  const activeSidebarId = resolveSidebarWorkspaceId(activeWorkspace);

  const currentItem =
    WORKSPACE_NAV_ITEMS.find((item) => item.id === activeSidebarId) ?? WORKSPACE_NAV_ITEMS[0];

  const handleNavClick = (id: WorkspaceId) => {
    setMobileOpen(false);
    onSelectWorkspace(id);
  };

  const renderSidebarNav = (navLabel: string) => (
    <nav aria-label={navLabel} className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
      {WORKSPACE_NAV_ITEMS.map((item) => {
        const isActive = item.id === activeSidebarId;
        const Icon = item.Icon;
        const needsSessionHint =
          (item.id === 'graph' || item.id === 'verification') && activeSession !== null;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavClick(item.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`relative w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-left transition-colors ${
              isActive
                ? 'bg-gradient-to-r from-[#00D4FF]/16 to-[#39FF14]/14 text-white border border-[#00E5FF]/60 shadow-[0_0_16px_rgba(0,212,255,0.14)]'
                : 'text-slate-300 hover:text-white hover:bg-[#0D1A33]/75 border border-transparent hover:border-[#00D4FF]/25'
            }`}
          >
            <Icon
              className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#39FF14]' : 'text-[#38E8FF]'}`}
              aria-hidden={true}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium truncate">{item.label}</span>
                {needsSessionHint && (
                  <span className="text-[10px] font-semibold text-[#5BFF7F] shrink-0">Ready</span>
                )}
              </div>
              <span className="block text-[11px] text-slate-400 truncate">{item.shortDesc}</span>
            </div>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="relative min-h-screen bg-[#050914] cyber-grid-bg text-slate-100 flex">
      {/* Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-lg focus:bg-[#00D4FF] focus:text-slate-950 focus:font-semibold"
      >
        Skip to main workspace
      </a>

      {/* Desktop Left Sidebar (264px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[264px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-[#00D4FF]/25 bg-[#080F1E] z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-[#00D4FF]/20 shrink-0">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-gradient-to-br from-[#00D4FF]/20 to-[#39FF14]/20 border border-[#00E5FF]/50 shadow-[0_0_12px_rgba(0,212,255,0.2)]">
            <Shield className="w-4 h-4 text-[#39FF14]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="block text-base font-bold tracking-tight text-white whitespace-nowrap">
              PAUSE
            </span>
            <span className="block text-[11px] text-[#38E8FF] whitespace-nowrap">
              Pre-Scam Intelligence
            </span>
          </div>
        </div>

        {renderSidebarNav('Workspace sidebar navigation')}

        <EmergencyReportingPanel />
      </aside>

      {/* Mobile Slide-Out Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-black/75 z-40 lg:hidden"
              aria-hidden="true"
            />
            <motion.aside
              id="mobile-workspace-drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-y-0 left-0 w-[280px] max-w-[85vw] bg-[#080F1E] border-r border-[#00D4FF]/30 z-50 flex flex-col lg:hidden"
            >
              <div className="h-16 px-4 flex items-center justify-between border-b border-[#00D4FF]/20">
                <div className="flex items-center gap-2.5">
                  <Shield className="w-5 h-5 text-[#39FF14]" aria-hidden="true" />
                  <span className="text-base font-bold text-white">PAUSE</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close workspace navigation"
                  className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#0D1A33]"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              {renderSidebarNav('Mobile workspace navigation')}
              <EmergencyReportingPanel />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar (64px) */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 border-b border-[#00D4FF]/20 bg-[#050914] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-expanded={mobileOpen}
              aria-controls="mobile-workspace-drawer"
              aria-label="Open workspace navigation"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#00D4FF]/35 bg-[#0A1428] text-[#38E8FF] hover:text-white"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#38E8FF] whitespace-nowrap">PAUSE</span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">/</span>
              <span className="font-semibold text-white truncate">{currentItem.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onSelectWorkspace('message')}
              className="px-4 py-2 min-h-[38px] text-xs sm:text-sm font-semibold text-slate-950 bg-gradient-to-r from-[#00D4FF] to-[#39FF14] hover:from-[#38E8FF] hover:to-[#66FF47] rounded-lg shadow-[0_0_16px_rgba(0,212,255,0.22)] transition-colors whitespace-nowrap shrink-0"
            >
              New assessment
            </button>
          </div>
        </header>

        <main id="main-content" className="flex-1 px-4 sm:px-6 lg:px-8 py-7 sm:py-9">
          <div className="max-w-6xl mx-auto">{children}</div>
        </main>

        <footer className="border-t border-[#00D4FF]/20 px-4 sm:px-6 lg:px-8 py-5 text-xs sm:text-sm text-slate-400">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <p className="text-slate-200 font-medium">
              PAUSE — Pre-Scam Safety &amp; Threat Intelligence Platform
            </p>
            <p className="text-slate-400">
              Independent pre-action screening. Always verify claims through official channels.
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
