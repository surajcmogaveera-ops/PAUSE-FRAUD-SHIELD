import { z } from 'zod';

export const CHANNEL_OPTIONS = [
  'sms',
  'whatsapp',
  'email',
  'url',
  'bank_kyc',
  'courier',
  'job_offer',
  'call_transcript',
] as const;

export type ChannelType = (typeof CHANNEL_OPTIONS)[number];

export const CHANNEL_LABELS: Record<ChannelType, string> = {
  sms: 'SMS message',
  whatsapp: 'WhatsApp message',
  email: 'Email',
  url: 'Website link (URL)',
  bank_kyc: 'Bank or KYC alert',
  courier: 'Courier or parcel notice',
  job_offer: 'Job or investment offer',
  call_transcript: 'Phone call notes',
};

export const RISK_LEVELS = [
  'HIGH',
  'NEEDS_CAUTION',
  'NO_OBVIOUS_WARNING_SIGNS',
] as const;

export type RiskLevel = (typeof RISK_LEVELS)[number];

export const CONFIDENCE_LEVELS = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

export const MAX_CONTENT_LENGTH = 10000;
export const MAX_CONTEXT_NOTE_LENGTH = 400;
export const MAX_IMAGE_FILES = 3;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB per image
export const MAX_IMAGE_DIMENSION = 4096;
export const MAX_IMAGE_PIXELS = 12_000_000;

export const AnalysisRequestSchema = z.object({
  channel: z.enum(CHANNEL_OPTIONS),
  content: z
    .string()
    .transform((val) => val.trim())
    .refine((val) => val.length > 0, {
      message: 'Please paste the message, link, or call details you want to check.',
    })
    .refine((val) => val.length <= MAX_CONTENT_LENGTH, {
      message: `Please keep the text under ${MAX_CONTENT_LENGTH.toLocaleString()} characters so we can review it safely.`,
    }),
  contextNote: z
    .string()
    .max(MAX_CONTEXT_NOTE_LENGTH, {
      message: `Context note must be ${MAX_CONTEXT_NOTE_LENGTH} characters or fewer.`,
    })
    .optional()
    .default(''),
});

export type AnalysisRequest = z.infer<typeof AnalysisRequestSchema>;

export const DetectedPatternSchema = z.object({
  pattern: z.string().min(1).max(120),
  evidence: z.string().min(1).max(400),
  explanation: z.string().min(1).max(500),
  source: z.enum(['ai', 'safety_check', 'both']),
});

export type DetectedPattern = z.infer<typeof DetectedPatternSchema>;

export const UrlInspectionSchema = z.object({
  detected_urls: z.array(z.string()),
  findings: z.array(z.string()),
  note: z.string(),
});

export type UrlInspection = z.infer<typeof UrlInspectionSchema>;

export const GeminiRawOutputSchema = z.object({
  risk_level: z.enum(RISK_LEVELS),
  summary: z.string().min(1).max(600),
  evidence_observed: z.array(z.string().min(1).max(400)).default([]),
  detected_patterns: z
    .array(
      z.object({
        pattern: z.string().min(1).max(120),
        evidence: z.string().min(1).max(400),
        explanation: z.string().min(1).max(500),
      }),
    )
    .default([]),
  requested_actions: z.array(z.string().min(1).max(250)).default([]),
  avoid_actions: z.array(z.string().min(1).max(250)).default([]),
  recommended_actions: z.array(z.string().min(1).max(250)).default([]),
  unverified_assumptions: z.array(z.string().min(1).max(300)).default([]),
  confidence: z.enum(CONFIDENCE_LEVELS).default('MEDIUM'),
  limitations: z.array(z.string().min(1).max(300)).default([]),
});

export type GeminiRawOutput = z.infer<typeof GeminiRawOutputSchema>;

export const ScamAnalysisResultSchema = z.object({
  risk_level: z.enum(RISK_LEVELS),
  risk_headline: z.string(),
  summary: z.string(),
  evidence_observed: z.array(z.string()),
  detected_patterns: z.array(DetectedPatternSchema),
  requested_actions: z.array(z.string()),
  avoid_actions: z.array(z.string()),
  recommended_actions: z.array(z.string()),
  unverified_assumptions: z.array(z.string()),
  confidence: z.enum(CONFIDENCE_LEVELS),
  limitations: z.array(z.string()),
  url_inspection: UrlInspectionSchema.nullable(),
  analysis_source: z.enum(['ai_and_safety_checks', 'safety_checks_fallback']),
  ai_status_note: z.string().optional(),
  safety_notice: z.string(),
});

export type ScamAnalysisResult = z.infer<typeof ScamAnalysisResultSchema>;

// ============================================================================
// SYSTEM 1: MULTI-MODAL SCAM INTELLIGENCE (Screenshots + QR + Text)
// ============================================================================

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export type AllowedImageMime = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const ImageEvidenceInputSchema = z.object({
  name: z.string().min(1).max(120),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  base64Data: z.string().min(1).max(6_000_000),
  clientQrPayloads: z.array(z.string().max(2000)).max(5).optional().default([]),
});

export type ImageEvidenceInput = z.infer<typeof ImageEvidenceInputSchema>;

export const MultimodalRequestSchema = z
  .object({
    channel: z.enum(CHANNEL_OPTIONS).default('whatsapp'),
    textContent: z.string().max(MAX_CONTENT_LENGTH).optional().default(''),
    contextNote: z.string().max(MAX_CONTEXT_NOTE_LENGTH).optional().default(''),
    images: z
      .array(ImageEvidenceInputSchema)
      .max(MAX_IMAGE_FILES, {
        message: `You can upload up to ${MAX_IMAGE_FILES} images per check.`,
      })
      .optional()
      .default([]),
  })
  .refine(
    (data) => data.textContent.trim().length > 0 || data.images.length > 0,
    {
      message: 'Please paste text or upload at least one screenshot or QR-code image.',
    },
  );

export type MultimodalRequest = z.infer<typeof MultimodalRequestSchema>;

export const EvidenceOriginSchema = z.enum([
  'text',
  'screenshot',
  'qr_code',
  'safety_check',
]);
export type EvidenceOrigin = z.infer<typeof EvidenceOriginSchema>;

export const FileExtractionResultSchema = z.object({
  fileName: z.string(),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  width: z.number(),
  height: z.number(),
  byteSize: z.number(),
  extractedText: z.string(),
  qrPayloads: z.array(z.string()),
  qrDecodeMethod: z.enum(['local_server_qr', 'local_client_qr', 'none']),
  visualWarnings: z.array(z.string()),
  ocrUncertainty: z.string().nullable(),
});

export type FileExtractionResult = z.infer<typeof FileExtractionResultSchema>;

export const CorrelatedFindingSchema = z.object({
  pattern: z.string(),
  evidence: z.string(),
  explanation: z.string(),
  sources: z.array(EvidenceOriginSchema),
  severity: z.enum(['HIGH', 'MEDIUM', 'LOW']),
});

export type CorrelatedFinding = z.infer<typeof CorrelatedFindingSchema>;

export const MultimodalAnalysisResultSchema = ScamAnalysisResultSchema.extend({
  file_extractions: z.array(FileExtractionResultSchema),
  correlated_findings: z.array(CorrelatedFindingSchema),
  supporting_signals: z.array(z.string()),
  conflicting_signals: z.array(z.string()),
});

export type MultimodalAnalysisResult = z.infer<typeof MultimodalAnalysisResultSchema>;

// ============================================================================
// SYSTEM 2: CONVERSATION INTELLIGENCE ENGINE
// ============================================================================

export const ConversationTurnInputSchema = z.object({
  id: z.string().min(1).max(64),
  sender: z.enum(['sender', 'user']),
  timestampLabel: z.string().max(40).optional().default(''),
  text: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length > 0, { message: 'Each message in the conversation needs text.' })
    .refine((v) => v.length <= 2000, { message: 'Each individual message must be 2,000 characters or fewer.' }),
});

export type ConversationTurnInput = z.infer<typeof ConversationTurnInputSchema>;

export const ConversationRequestSchema = z.object({
  channel: z.enum(CHANNEL_OPTIONS).default('whatsapp'),
  contextNote: z.string().max(MAX_CONTEXT_NOTE_LENGTH).optional().default(''),
  messages: z
    .array(ConversationTurnInputSchema)
    .min(1, { message: 'Add at least one message to analyze the conversation.' })
    .max(25, { message: 'Please keep conversations to 25 messages or fewer.' }),
});

export type ConversationRequest = z.infer<typeof ConversationRequestSchema>;

export const ConversationTurnFindingSchema = z.object({
  id: z.string(),
  order: z.number(),
  sender: z.enum(['sender', 'user']),
  timestampLabel: z.string(),
  text: z.string(),
  turn_risk: z.enum(RISK_LEVELS),
  tactics: z.array(z.string()),
  requested_actions: z.array(z.string()),
  evidence: z.array(z.string()),
});

export type ConversationTurnFinding = z.infer<typeof ConversationTurnFindingSchema>;

export const ConversationAnalysisResultSchema = ScamAnalysisResultSchema.extend({
  escalation_detected: z.boolean(),
  escalation_summary: z.string(),
  risk_trajectory: z.array(z.enum(RISK_LEVELS)),
  turn_findings: z.array(ConversationTurnFindingSchema),
});

export type ConversationAnalysisResult = z.infer<typeof ConversationAnalysisResultSchema>;

// ============================================================================
// SYSTEM 3: INDIAN UPI & PAYMENT SAFETY ANALYZER
// ============================================================================

export const UPI_INPUT_MODES = ['message', 'upi_link', 'qr_text'] as const;
export type UpiInputMode = (typeof UPI_INPUT_MODES)[number];

export const UpiAnalysisRequestSchema = z.object({
  inputMode: z.enum(UPI_INPUT_MODES).default('message'),
  content: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length > 0, {
      message: 'Please paste a UPI payment message, collect notice, or QR link text.',
    })
    .refine((v) => v.length <= MAX_CONTENT_LENGTH, {
      message: `Please keep the pasted text under ${MAX_CONTENT_LENGTH.toLocaleString()} characters.`,
    }),
  contextNote: z.string().max(MAX_CONTEXT_NOTE_LENGTH).optional().default(''),
});

export type UpiAnalysisRequest = z.infer<typeof UpiAnalysisRequestSchema>;

export const UpiParsedDetailsSchema = z.object({
  has_upi_uri: z.boolean(),
  detected_vpas: z.array(z.string()),
  payee_name: z.string().nullable(),
  amount: z.string().nullable(),
  transaction_note: z.string().nullable(),
  payment_pattern: z.enum([
    'collect_request',
    'qr_scan',
    'upi_link',
    'refund_claim',
    'pin_or_otp_prompt',
    'general_payment',
  ]),
  pattern_explanation: z.string(),
});

export type UpiParsedDetails = z.infer<typeof UpiParsedDetailsSchema>;

export const UpiAnalysisResultSchema = ScamAnalysisResultSchema.extend({
  upi_details: UpiParsedDetailsSchema,
  upi_red_flags: z.array(z.string()),
  payment_safety_rules: z.array(z.string()),
});

export type UpiAnalysisResult = z.infer<typeof UpiAnalysisResultSchema>;

// ============================================================================
// SYSTEM 4: EXPLAINABLE SCAM INTELLIGENCE GRAPH
// ============================================================================

export const GraphNodeCategorySchema = z.enum([
  'source',
  'phrase',
  'tactic',
  'action',
  'url',
  'url_indicator',
  'risk',
  'precaution',
]);

export type GraphNodeCategory = z.infer<typeof GraphNodeCategorySchema>;

export interface IntelligenceGraphNode {
  id: string;
  category: GraphNodeCategory;
  label: string;
  detail: string;
  sourceRef: string;
  riskHint?: RiskLevel;
}

export interface IntelligenceGraphEdge {
  id: string;
  from: string;
  to: string;
  relation: string;
}

export interface IntelligenceGraphData {
  nodes: IntelligenceGraphNode[];
  edges: IntelligenceGraphEdge[];
  summaryText: string;
}

// ============================================================================
// SYSTEM 5: GUIDED VERIFICATION ASSISTANT
// ============================================================================

export interface VerificationStep {
  id: string;
  stepNumber: number;
  category: 'identity_claim' | 'warning_sign' | 'independent_check' | 'guardrail';
  title: string;
  instruction: string;
  criticalGuardrail?: string;
}

export interface VerificationPlan {
  claimedIdentity: string;
  riskLevel: RiskLevel;
  summary: string;
  steps: VerificationStep[];
  finalPrecautions: string[];
  boundaryNotice: string;
}

// ============================================================================
// SYSTEM 6: EVALUATION & RELIABILITY ENGINE
// ============================================================================

export interface BenchmarkCase {
  id: string;
  title: string;
  category: string;
  channel: ChannelType;
  content: string;
  contextNote?: string;
  expectedBinary: 'SCAM' | 'SAFE';
  expectedRiskLevel: RiskLevel;
  isPromptInjection?: boolean;
  isMultimodalText?: boolean;
}

export interface BenchmarkCaseOutcome {
  id: string;
  title: string;
  category: string;
  expectedBinary: 'SCAM' | 'SAFE';
  expectedRiskLevel: RiskLevel;
  predictedRiskLevel: RiskLevel;
  predictedBinary: 'SCAM' | 'SAFE';
  correctBinary: boolean;
  exactLevelMatch: boolean;
  latencyMs: number;
  analysisSource: 'ai_and_safety_checks' | 'safety_checks_fallback';
  aiFailed: boolean;
  usedFallback: boolean;
  errorMessage?: string;
}

export interface EvaluationMetricsSummary {
  totalCases: number;
  completedCases: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  f1Score: number;
  falsePositiveRate: number;
  falseNegativeRate: number;
  avgLatencyMs: number;
  aiFailureCount: number;
  aiFailureRate: number;
  fallbackCount: number;
  fallbackFrequency: number;
  cancelled: boolean;
  runTimestamp: string;
  outcomes: BenchmarkCaseOutcome[];
  limitations: string[];
}

export type WorkspaceId =
  | 'home'
  | 'message'
  | 'multimodal'
  | 'conversation'
  | 'upi'
  | 'decisions'
  | 'documents'
  | 'search'
  | 'advisor'
  | 'topology3d'
  | 'graph'
  | 'verification'
  | 'evaluation';

export interface ActiveSessionAnalysis {
  workspaceOrigin: 'message' | 'multimodal' | 'conversation' | 'upi';
  title: string;
  channel: ChannelType;
  rawText: string;
  contextNote: string;
  result: ScamAnalysisResult;
  multimodal?: MultimodalAnalysisResult;
  conversation?: ConversationAnalysisResult;
  upi?: UpiAnalysisResult;
}

// ============================================================================
// SYSTEM 7: CALIBRATED DECISIONS API (gemini-decision-1)
// ============================================================================

export const DecisionEvaluationRequestSchema = z.object({
  content: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length > 0, {
      message: 'Please paste text to evaluate with the Decision Scorer.',
    })
    .refine((v) => v.length <= MAX_CONTENT_LENGTH, {
      message: `Please keep text under ${MAX_CONTENT_LENGTH.toLocaleString()} characters.`,
    }),
  contextNote: z.string().max(MAX_CONTEXT_NOTE_LENGTH).optional().default(''),
});

export type DecisionEvaluationRequest = z.infer<typeof DecisionEvaluationRequestSchema>;

export interface DecisionNoulGate {
  id: string;
  label: string;
  probabilityYes: number;
  confidence: number;
  triggered: boolean;
}

export interface DecisionChoiceResult {
  chosenCategory: string;
  confidence: number;
  probabilities: Record<string, number>;
}

export interface DecisionScoreResult {
  expectedScore: number;
  maxScore: number;
  normalizedScore: number;
  topLevelLabel: string;
  confidence: number;
  probabilities: Record<string, number>;
  legend: Record<string, string>;
}

export interface DecisionEvaluationResponse {
  model: 'gemini-decision-1';
  noulGates: DecisionNoulGate[];
  categoryChoice: DecisionChoiceResult;
  severityRubric: DecisionScoreResult;
  evaluatedAt: string;
}

// ============================================================================
// SYSTEM 8: DOCUMENT & FILE THREAT ANALYZER (gemini-4-hydrogen)
// ============================================================================

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
] as const;

export type AllowedDocumentMime = (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number];

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export const DocumentAnalysisRequestSchema = z.object({
  fileName: z.string().min(1).max(180),
  mimeType: z.enum(ALLOWED_DOCUMENT_MIME_TYPES),
  base64Data: z.string().min(1).max(14_500_000),
  focusQuestion: z.string().max(600).optional().default(''),
});

export type DocumentAnalysisRequest = z.infer<typeof DocumentAnalysisRequestSchema>;

export interface DocumentRedFlag {
  claim: string;
  reason: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
}

export interface DocumentAnalysisResult {
  fileName: string;
  mimeType: AllowedDocumentMime;
  byteSize: number;
  documentType: string;
  riskLevel: RiskLevel;
  executiveSummary: string;
  keyPoints: string[];
  redFlags: DocumentRedFlag[];
  requestedActions: string[];
  safeNextSteps: string[];
  confidence: ConfidenceLevel;
  analyzedAt: string;
}

export const DocumentQuestionRequestSchema = z.object({
  fileName: z.string().min(1).max(180),
  mimeType: z.enum(ALLOWED_DOCUMENT_MIME_TYPES),
  base64Data: z.string().min(1).max(14_500_000),
  question: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length > 0, { message: 'Please enter a question about the document.' })
    .refine((v) => v.length <= 1000, { message: 'Question must be 1,000 characters or fewer.' }),
});

export type DocumentQuestionRequest = z.infer<typeof DocumentQuestionRequestSchema>;

export interface DocumentQuestionResult {
  answer: string;
  answeredAt: string;
}

// ============================================================================
// SYSTEM 9: GOOGLE SEARCH GROUNDING & ADVISOR CHAT
// ============================================================================

export interface GroundingWebSource {
  title: string;
  uri: string;
}

export const SearchVerifyRequestSchema = z.object({
  query: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 3, {
      message: 'Please enter at least 3 characters to verify via Google Search.',
    })
    .refine((v) => v.length <= 2000, {
      message: 'Query must be 2,000 characters or fewer.',
    }),
  contextNote: z.string().max(MAX_CONTEXT_NOTE_LENGTH).optional().default(''),
});

export type SearchVerifyRequest = z.infer<typeof SearchVerifyRequestSchema>;

export interface SearchVerifyResult {
  answerMarkdown: string;
  sources: GroundingWebSource[];
  searchQueries: string[];
  checkedAt: string;
}

export const ADVISOR_CHAT_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
] as const;

export type AdvisorChatModel = (typeof ADVISOR_CHAT_MODELS)[number];

export const AdvisorChatTurnSchema = z.object({
  role: z.enum(['user', 'model']),
  text: z.string().min(1).max(6000),
});

export type AdvisorChatTurn = z.infer<typeof AdvisorChatTurnSchema>;

export const AdvisorChatRequestSchema = z.object({
  model: z.enum(ADVISOR_CHAT_MODELS).default('gemini-4-hydrogen'),
  message: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length > 0, { message: 'Please enter a message for the Scam Advisor.' })
    .refine((v) => v.length <= 4000, { message: 'Message must be 4,000 characters or fewer.' }),
  history: z.array(AdvisorChatTurnSchema).max(30).optional().default([]),
  useGoogleSearch: z.boolean().optional().default(true),
  activeScanContext: z.string().max(4000).optional().default(''),
});

export type AdvisorChatRequest = z.infer<typeof AdvisorChatRequestSchema>;

export interface AdvisorChatResponse {
  reply: string;
  modelUsed: AdvisorChatModel;
  sources: GroundingWebSource[];
  respondedAt: string;
}

