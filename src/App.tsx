import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import {
  Box,
  ClipboardCheck,
  FileSearch,
  Globe,
  Image as ImageIcon,
  MessageSquareWarning,
  MessagesSquare,
  Network,
  Scale,
} from 'lucide-react';
import { Toast, type ToastMessage } from './components/Toast.tsx';
import { WorkspaceShell } from './components/WorkspaceShell.tsx';
import type {
  ActiveSessionAnalysis,
  ChannelType,
  WorkspaceId,
} from './shared/types.ts';

const HomeDashboard = lazy(() =>
  import('./features/home/HomeDashboard.tsx').then((m) => ({ default: m.HomeDashboard })),
);
const MessageWorkspace = lazy(() =>
  import('./features/message/MessageWorkspace.tsx').then((m) => ({ default: m.MessageWorkspace })),
);
const MultimodalWorkspace = lazy(() =>
  import('./features/multimodal/MultimodalWorkspace.tsx').then((m) => ({
    default: m.MultimodalWorkspace,
  })),
);
const ConversationWorkspace = lazy(() =>
  import('./features/conversation/ConversationWorkspace.tsx').then((m) => ({
    default: m.ConversationWorkspace,
  })),
);
const UpiSafetyWorkspace = lazy(() =>
  import('./features/upi-safety/UpiSafetyWorkspace.tsx').then((m) => ({
    default: m.UpiSafetyWorkspace,
  })),
);
const IntelligenceGraphWorkspace = lazy(() =>
  import('./features/intelligence-graph/IntelligenceGraphWorkspace.tsx').then((m) => ({
    default: m.IntelligenceGraphWorkspace,
  })),
);
const GuidedVerificationWorkspace = lazy(() =>
  import('./features/guided-verification/GuidedVerificationWorkspace.tsx').then((m) => ({
    default: m.GuidedVerificationWorkspace,
  })),
);
const EvaluationDashboard = lazy(() =>
  import('./features/evaluation/EvaluationDashboard.tsx').then((m) => ({
    default: m.EvaluationDashboard,
  })),
);
const DecisionScorerWorkspace = lazy(() =>
  import('./features/decisions/DecisionScorerWorkspace.tsx').then((m) => ({
    default: m.DecisionScorerWorkspace,
  })),
);
const DocumentAnalyzerWorkspace = lazy(() =>
  import('./features/documents/DocumentAnalyzerWorkspace.tsx').then((m) => ({
    default: m.DocumentAnalyzerWorkspace,
  })),
);
const SearchVerifyWorkspace = lazy(() =>
  import('./features/search/SearchVerifyWorkspace.tsx').then((m) => ({
    default: m.SearchVerifyWorkspace,
  })),
);
const ScamAdvisorWorkspace = lazy(() =>
  import('./features/advisor/ScamAdvisorWorkspace.tsx').then((m) => ({
    default: m.ScamAdvisorWorkspace,
  })),
);
const Topology3DWorkspace = lazy(() =>
  import('./features/topology3d/Topology3DWorkspace.tsx').then((m) => ({
    default: m.Topology3DWorkspace,
  })),
);

interface SubTabOption {
  id: WorkspaceId;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

const SCREENER_TABS: SubTabOption[] = [
  { id: 'message', label: 'Message & Links', Icon: MessageSquareWarning },
  { id: 'multimodal', label: 'Screenshots & QR', Icon: ImageIcon },
  { id: 'conversation', label: 'Conversation Timeline', Icon: MessagesSquare },
  { id: 'documents', label: 'Documents (PDF/Office)', Icon: FileSearch },
];

const GRAPH_TABS: SubTabOption[] = [
  { id: 'graph', label: '2D Intelligence Graph', Icon: Network },
  { id: 'topology3d', label: '3D Threat Topology', Icon: Box },
];

const VERIFY_TABS: SubTabOption[] = [
  { id: 'verification', label: 'Guided Checklist', Icon: ClipboardCheck },
  { id: 'search', label: 'Web Threat Search', Icon: Globe },
  { id: 'decisions', label: 'Calibrated Decision Scorer', Icon: Scale },
];

function SubWorkspaceTabs({
  tabs,
  activeId,
  onSelect,
  ariaLabel,
}: {
  tabs: SubTabOption[];
  activeId: WorkspaceId;
  onSelect: (id: WorkspaceId) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="mb-6 inline-flex flex-wrap gap-1.5 rounded-xl p-1.5 bg-[#080F1E] border border-[#00D4FF]/30"
    >
      {tabs.map((tab) => {
        const isSelected = tab.id === activeId;
        const Icon = tab.Icon;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onSelect(tab.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              isSelected
                ? 'bg-gradient-to-r from-[#00D4FF] to-[#39FF14] text-slate-950 shadow-[0_0_12px_rgba(0,212,255,0.2)]'
                : 'text-slate-300 hover:text-white hover:bg-[#0D1A33]'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function WorkspaceSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading workspace"
      className="glass-panel border border-[#00D4FF]/25 rounded-2xl p-6 sm:p-8 space-y-5 animate-pulse"
    >
      <div className="h-4 w-40 rounded bg-[#0D1F3D]" />
      <div className="h-8 w-80 max-w-full rounded bg-[#0D1F3D]" />
      <div className="h-28 w-full rounded-xl bg-[#081226]" />
      <div className="h-12 w-48 rounded-xl bg-[#0D1F3D]" />
    </div>
  );
}

export default function App() {
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>('home');
  const [preferredMessageChannel, setPreferredMessageChannel] = useState<ChannelType>('sms');
  const [activeSession, setActiveSession] = useState<ActiveSessionAnalysis | null>(null);
  const [checkedStepsBySession, setCheckedStepsBySession] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: 'info' | 'success' = 'info') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleSelectWorkspace = useCallback((id: WorkspaceId) => {
    setActiveWorkspace(id);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleSelectChannelForMessage = useCallback(
    (channel: ChannelType) => {
      setPreferredMessageChannel(channel);
      setActiveWorkspace('message');
      window.scrollTo({ top: 0, behavior: 'auto' });
      showToast('Channel selected in Message Analysis', 'info');
    },
    [showToast],
  );

  const handleAnalysisComplete = useCallback((session: ActiveSessionAnalysis) => {
    setActiveSession(session);
    setCheckedStepsBySession({});
  }, []);

  const handleResetSession = useCallback(() => {
    setActiveSession(null);
    setCheckedStepsBySession({});
    showToast('Analysis cleared', 'info');
  }, [showToast]);

  const handleToggleVerificationStep = useCallback((stepId: string) => {
    setCheckedStepsBySession((prev) => ({
      ...prev,
      [stepId]: !prev[stepId],
    }));
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <WorkspaceShell
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={handleSelectWorkspace}
        activeSession={activeSession}
        onResetSession={handleResetSession}
      >
        <Suspense fallback={<WorkspaceSkeleton />}>
          <div>
            {activeWorkspace === 'home' && (
              <HomeDashboard
                onSelectWorkspace={handleSelectWorkspace}
                onSelectChannelForMessage={handleSelectChannelForMessage}
                activeSession={activeSession}
              />
            )}

            {(activeWorkspace === 'message' ||
              activeWorkspace === 'multimodal' ||
              activeWorkspace === 'conversation' ||
              activeWorkspace === 'documents') && (
              <SubWorkspaceTabs
                tabs={SCREENER_TABS}
                activeId={activeWorkspace}
                onSelect={handleSelectWorkspace}
                ariaLabel="Scam Screener input tools"
              />
            )}

            {(activeWorkspace === 'graph' || activeWorkspace === 'topology3d') && (
              <SubWorkspaceTabs
                tabs={GRAPH_TABS}
                activeId={activeWorkspace}
                onSelect={handleSelectWorkspace}
                ariaLabel="Threat Map and Graph views"
              />
            )}

            {(activeWorkspace === 'verification' ||
              activeWorkspace === 'search' ||
              activeWorkspace === 'decisions') && (
              <SubWorkspaceTabs
                tabs={VERIFY_TABS}
                activeId={activeWorkspace}
                onSelect={handleSelectWorkspace}
                ariaLabel="Verification, Web Search, and Decision Scorer tools"
              />
            )}

            {activeWorkspace === 'message' && (
              <MessageWorkspace
                initialChannel={preferredMessageChannel}
                onAnalysisComplete={handleAnalysisComplete}
                onOpenWorkspace={handleSelectWorkspace}
                onNotify={showToast}
              />
            )}

            {activeWorkspace === 'multimodal' && (
              <MultimodalWorkspace
                onAnalysisComplete={handleAnalysisComplete}
                onOpenWorkspace={handleSelectWorkspace}
                onNotify={showToast}
              />
            )}

            {activeWorkspace === 'conversation' && (
              <ConversationWorkspace
                onAnalysisComplete={handleAnalysisComplete}
                onOpenWorkspace={handleSelectWorkspace}
                onNotify={showToast}
              />
            )}

            {activeWorkspace === 'upi' && (
              <UpiSafetyWorkspace
                onAnalysisComplete={handleAnalysisComplete}
                onOpenWorkspace={handleSelectWorkspace}
                onNotify={showToast}
              />
            )}

            {activeWorkspace === 'decisions' && (
              <DecisionScorerWorkspace
                activeSession={activeSession}
                onNotify={showToast}
              />
            )}

            {activeWorkspace === 'documents' && <DocumentAnalyzerWorkspace />}

            {activeWorkspace === 'search' && (
              <SearchVerifyWorkspace
                activeSession={activeSession}
                onNotify={showToast}
              />
            )}

            {activeWorkspace === 'advisor' && (
              <ScamAdvisorWorkspace
                activeSession={activeSession}
                onNotify={showToast}
              />
            )}

            {activeWorkspace === 'topology3d' && (
              <Topology3DWorkspace
                activeSession={activeSession}
                onOpenWorkspace={handleSelectWorkspace}
              />
            )}

            {activeWorkspace === 'graph' && (
              <IntelligenceGraphWorkspace
                activeSession={activeSession}
                onOpenWorkspace={handleSelectWorkspace}
              />
            )}

            {activeWorkspace === 'verification' && (
              <GuidedVerificationWorkspace
                activeSession={activeSession}
                checkedStepIds={checkedStepsBySession}
                onToggleStep={handleToggleVerificationStep}
                onOpenWorkspace={handleSelectWorkspace}
              />
            )}

            {activeWorkspace === 'evaluation' && <EvaluationDashboard />}
          </div>
        </Suspense>
      </WorkspaceShell>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </MotionConfig>
  );
}
