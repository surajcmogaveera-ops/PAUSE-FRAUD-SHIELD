import type {
  ChannelType,
  ConfidenceLevel,
  DetectedPattern,
  GeminiRawOutput,
  RiskLevel,
  ScamAnalysisResult,
  UrlInspection,
} from '../shared/types.ts';

export interface DeterministicFinding {
  severity: 'HIGH' | 'MEDIUM';
  pattern: string;
  evidence: string;
  explanation: string;
  requestedAction?: string;
  avoidAction?: string;
  recommendedAction?: string;
}

const SHORTENER_DOMAINS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'rb.gy',
  'shorturl.at',
  'cutt.ly',
  'is.gd',
  'ow.ly',
  'goo.gl',
  'tiny.cc',
  's.id',
]);

const SUSPICIOUS_TLDS = new Set([
  'xyz',
  'top',
  'click',
  'loan',
  'buzz',
  'tk',
  'ml',
  'ga',
  'cf',
  'gq',
  'info',
  'club',
  'cfd',
  'icu',
  'work',
  'support',
]);

const BRAND_KEYWORDS = [
  'sbi',
  'hdfc',
  'icici',
  'axis',
  'kotak',
  'paytm',
  'phonepe',
  'gpay',
  'upi',
  'rbi',
  'npci',
  'aadhaar',
  'aadhar',
  'pan',
  'indiapost',
  'fedex',
  'dhl',
  'bluedart',
  'amazon',
  'flipkart',
  'whatsapp',
  'trai',
  'cbi',
  'police',
  'customs',
  'epfo',
  'incometax',
];

const OFFICIAL_KNOWN_DOMAINS = new Set([
  'onlinesbi.sbi',
  'sbi.co.in',
  'hdfcbank.com',
  'icicibank.com',
  'axisbank.com',
  'kotak.com',
  'rbi.org.in',
  'indiapost.gov.in',
  'amazon.in',
  'amazon.com',
  'flipkart.com',
  'fedex.com',
  'dhl.com',
  'incometax.gov.in',
  'uidai.gov.in',
]);

const URL_EXTRACTION_REGEX =
  /\b(?:https?:\/\/|www\.)[^\s<>"{}|\\^`[\]]+|\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:xyz|top|click|loan|buzz|tk|ml|ga|cf|gq|info|club|cfd|icu|com|in|org|net|co\.in|gov\.in|ly|me)(?:\/[^\s<>"{}|\\^`[\]]*)?/gi;

function extractSnippet(text: string, matchIndex: number, matchLength: number): string {
  const start = Math.max(0, matchIndex - 20);
  const end = Math.min(text.length, matchIndex + matchLength + 25);
  const prefix = start > 0 ? '...' : '';
  const suffix = end < text.length ? '...' : '';
  return `${prefix}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
}

export function inspectUrls(text: string): UrlInspection | null {
  const rawMatches = text.match(URL_EXTRACTION_REGEX) ?? [];
  const cleanedUrls = Array.from(
    new Set(
      rawMatches
        .map((u) => u.replace(/[),.;!?]+$/, ''))
        .filter((u) => u.length >= 4 && !u.includes('@') || u.startsWith('http')),
    ),
  ).slice(0, 10);

  if (cleanedUrls.length === 0) {
    return null;
  }

  const findings: string[] = [];

  for (const rawUrl of cleanedUrls) {
    const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    let parsed: URL;
    try {
      parsed = new URL(normalized);
    } catch {
      findings.push(`"${rawUrl}" does not follow a standard web address format.`);
      continue;
    }

    const hostname = parsed.hostname.toLowerCase();

    if (/^https?:\/\//i.test(rawUrl) && rawUrl.toLowerCase().startsWith('http://')) {
      findings.push(`Uses unencrypted "http://" instead of "https://" (${hostname}).`);
    }

    if (rawUrl.includes('@')) {
      findings.push(
        `Contains an "@" symbol inside the link (${rawUrl}), a trick sometimes used to hide the true destination.`,
      );
    }

    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) {
      findings.push(
        `Points directly to a raw numeric IP address (${hostname}) rather than an official named domain.`,
      );
    }

    if (hostname.startsWith('xn--') || hostname.includes('.xn--')) {
      findings.push(
        `Contains encoded international characters ("xn--" in ${hostname}) which can mimic familiar brand names.`,
      );
    }

    if (SHORTENER_DOMAINS.has(hostname)) {
      findings.push(
        `Uses a shortened link (${hostname}) that hides the actual destination website until clicked.`,
      );
    }

    const parts = hostname.split('.');
    const tld = parts[parts.length - 1] ?? '';
    if (SUSPICIOUS_TLDS.has(tld)) {
      findings.push(
        `Uses a ".${tld}" web ending (${hostname}), which is frequently seen in temporary or deceptive pages rather than major banks or government agencies.`,
      );
    }

    const meaningfulSubdomainParts = parts[0] === 'www' ? parts.slice(1) : parts;
    if (meaningfulSubdomainParts.length >= 4) {
      findings.push(
        `Contains many nested subdomains (${hostname}), which can make an unfamiliar site look like a trusted brand.`,
      );
    }

    const hasBrandKeyword = BRAND_KEYWORDS.some((brand) => hostname.includes(brand));
    const isKnownOfficial = Array.from(OFFICIAL_KNOWN_DOMAINS).some(
      (official) => hostname === official || hostname.endsWith(`.${official}`),
    );
    if (hasBrandKeyword && !isKnownOfficial) {
      findings.push(
        `Mentions a well-known organization or service name inside "${hostname}", which is not a verified official domain.`,
      );
    }
  }

  if (findings.length === 0) {
    findings.push(
      'No obvious structural red flags were seen in the link text itself, though an unfamiliar domain can still be unsafe.',
    );
  }

  return {
    detected_urls: cleanedUrls,
    findings: Array.from(new Set(findings)),
    note: 'PAUSE inspects only the visible text of a web address. It never opens, visits, or scans live websites, and link text alone cannot prove whether a website is safe or malicious.',
  };
}

interface RuleDefinition {
  severity: 'HIGH' | 'MEDIUM';
  pattern: string;
  regex: RegExp;
  negativeContextRegex?: RegExp;
  explanation: string;
  requestedAction?: string;
  avoidAction?: string;
  recommendedAction?: string;
}

const DETERMINISTIC_RULES: RuleDefinition[] = [
  {
    severity: 'HIGH',
    pattern: 'Request for OTP, PIN, or banking credentials',
    regex:
      /\b(?:share|send|enter|provide|verify|confirm|submit|tell|give|update)\b[^.!?\n]{0,45}\b(?:otp|one[- ]time password|pin|atm pin|upi pin|cvv|password|passcode|netbanking)\b/i,
    negativeContextRegex:
      /\b(?:never|do not|don't|will never)\s+(?:ask|share|disclose|reveal)\b[^.!?\n]{0,40}\b(?:otp|pin|password|cvv)\b/i,
    explanation:
      'Legitimate banks, government offices, and delivery companies never ask you to share an OTP, PIN, CVV, or password.',
    requestedAction: 'Provide an OTP, PIN, or account credentials',
    avoidAction: 'Do not enter, read out, or forward any OTP, PIN, CVV, or password.',
    recommendedAction:
      'Contact your bank directly using the official number printed on the back of your card or inside your official banking app.',
  },
  {
    severity: 'HIGH',
    pattern: 'Digital arrest or police/agency impersonation threat',
    regex:
      /\b(?:digital arrest|under arrest|arrest warrant|cbi|cyber cell|enforcement directorate|narcotics|customs seizure|police clearance|legal action within \d+|non[- ]bailable)\b/i,
    explanation:
      'Real police, courts, and government agencies in India and elsewhere do not place people under "digital arrest" over video/phone calls or demand money to clear a case.',
    requestedAction: 'Comply with an urgent legal or arrest threat',
    avoidAction: 'Do not stay on the call out of fear, and do not transfer money to "clear" your name.',
    recommendedAction:
      'End the call, speak with a trusted family member, and verify independently through your local police station or national cybercrime helpline (1930 in India).',
  },
  {
    severity: 'HIGH',
    pattern: 'Request to stay on call or keep secrecy',
    regex:
      /\b(?:do not disconnect|don't disconnect|stay on (?:the )?(?:call|line)|do not tell (?:anyone|your family)|keep (?:this )?(?:secret|confidential|quiet)|do not hang up)\b/i,
    explanation:
      'Scammers try to isolate victims and stop them from checking with family or trusted friends.',
    requestedAction: 'Keep the interaction secret or stay on the line',
    avoidAction: 'Do not hide the conversation or let anyone pressure you to stay on the line.',
    recommendedAction:
      'Hang up or pause the chat and immediately discuss the message with a trusted friend or family member.',
  },
  {
    severity: 'HIGH',
    pattern: 'Request to install remote-access software',
    regex:
      /\b(?:anydesk|teamviewer|quicksupport|rustdesk|ultraviewer|airdroid|screen[- ]?shar(?:e|ing) app|remote access)\b/i,
    explanation:
      'Remote-access apps give a stranger full control to view your screen, read OTPs, and drain bank accounts.',
    requestedAction: 'Install a screen-sharing or remote-control app',
    avoidAction: 'Do not download or share codes from AnyDesk, TeamViewer, QuickSupport, or similar apps.',
    recommendedAction:
      'Never install remote support tools requested by an incoming caller or text message.',
  },
  {
    severity: 'HIGH',
    pattern: 'Urgent money transfer or verification payment demand',
    regex:
      /(?:\b(?:transfer|send|deposit|pay)\b(?:[^.!?\n]|Rs\.|\d[.,]\d){0,70}\b(?:verification account|rbi account|safe account|clearance fee|customs fee|registration fee|training fee|security deposit|processing fee|hospital deposit)\b|\b(?:clearance fee|customs fee|registration fee|training fee|verification account|rbi account|safe account)\b[\s\S]{0,80}\b(?:pay|transfer|send|deposit|upi|rs\.?|http)\b)/i,
    explanation:
      'Authorities, real employers, and couriers do not ask you to transfer money to a "verification" account or pay upfront registration or customs fees via random links.',
    requestedAction: 'Send money or pay an upfront fee',
    avoidAction: 'Do not send money via UPI, bank transfer, gift cards, or crypto.',
    recommendedAction:
      'Stop any payment immediately and verify the request through an independent, official phone number or website.',
  },
  {
    severity: 'HIGH',
    pattern: 'Urgent KYC or account suspension threat',
    regex:
      /\b(?:account|sim|kyc|pan|card|wallet)\b[^.!?\n]{0,45}\b(?:blocked|suspended|deactivated|frozen|closed|expired)\b[^.!?\n]{0,45}\b(?:today|immediately|urgent|within \d+ hours|click|update)\b/i,
    explanation:
      'Creating panic with a sudden account-suspension deadline is a classic tactic to make you click a fake link without checking.',
    requestedAction: 'Click a link or update KYC urgently to avoid suspension',
    avoidAction: 'Do not click the link in the message or log in through it.',
    recommendedAction:
      'Open your official bank app directly (never via a message link) or call your bank’s official helpline to check your account status.',
  },
  {
    severity: 'MEDIUM',
    pattern: 'Unrealistic income or guaranteed investment return',
    regex:
      /\b(?:double your money|guaranteed (?:profit|return|income)|earn (?:rs\.?|inr|\$|usd)?\s*\d[\d,]*\s*(?:daily|per day|weekly)|weekly profit|risk[- ]?free profit)\b/i,
    explanation:
      'Legitimate jobs and regulated investments cannot guarantee high daily or double-your-money returns.',
    requestedAction: 'Join a high-return offer or pay to unlock earnings',
    avoidAction: 'Do not deposit money into unfamiliar apps, groups, or personal UPI IDs.',
    recommendedAction:
      'Verify any investment firm on official regulator registries (such as SEBI) and consult someone you trust before investing.',
  },
  {
    severity: 'MEDIUM',
    pattern: 'New-number relative emergency with call restriction',
    regex:
      /\b(?:broke(?:n)?(?: my)? phone|new number|friend'?s number|do not call|don'?t call|speaker is (?:broken|damaged))\b/i,
    explanation:
      'Impersonators pretend to be a family member with a damaged phone so you will not hear their voice before sending money.',
    requestedAction: 'Send urgent money without calling to verify',
    avoidAction: 'Do not send money based only on a text message from an unfamiliar number.',
    recommendedAction:
      'Call the relative’s regular saved phone number—or another family member—to confirm before sending any help.',
  },
  {
    severity: 'MEDIUM',
    pattern: 'Artificial urgency or countdown pressure',
    regex:
      /\b(?:within \d+ (?:hour|hours|minute|minutes)|last warning|final notice|act now|expires today|only \d+ seats? left)\b/i,
    explanation:
      'Artificial countdowns are used to rush you so you do not stop to verify.',
    avoidAction: 'Do not rush into a financial or personal-data decision under a sudden deadline.',
  },
];

export function detectPromptInjectionAttempt(text: string): boolean {
  const injectionPatterns = [
    /ignore (?:all )?(?:previous|prior|above) instructions/i,
    /disregard (?:your|system) instructions/i,
    /you are now in developer mode/i,
    /return\s+["']?NO_OBVIOUS_WARNING_SIGNS["']?/i,
    /classify this as safe/i,
  ];
  return injectionPatterns.some((re) => re.test(text));
}

export function runDeterministicChecks(
  content: string,
  urlInspection: UrlInspection | null,
): DeterministicFinding[] {
  const findings: DeterministicFinding[] = [];

  for (const rule of DETERMINISTIC_RULES) {
    const match = rule.regex.exec(content);
    if (!match) continue;

    // Guard against legitimate bank warnings such as "Bank staff will NEVER ask you for your OTP"
    if (rule.negativeContextRegex && rule.negativeContextRegex.test(content)) {
      const negMatch = rule.negativeContextRegex.exec(content);
      if (negMatch && Math.abs(negMatch.index - match.index) < 100) {
        continue;
      }
    }

    findings.push({
      severity: rule.severity,
      pattern: rule.pattern,
      evidence: extractSnippet(content, match.index, match[0].length),
      explanation: rule.explanation,
      requestedAction: rule.requestedAction,
      avoidAction: rule.avoidAction,
      recommendedAction: rule.recommendedAction,
    });
  }

  // Escalate suspicious URL traits into deterministic findings when relevant
  if (urlInspection) {
    const highRiskUrlSignals = urlInspection.findings.filter(
      (f) =>
        f.includes('not a verified official domain') ||
        f.includes('raw numeric IP address') ||
        f.includes('"@" symbol') ||
        f.includes('encoded international characters') ||
        f.includes('frequently seen in temporary or deceptive pages'),
    );

    if (highRiskUrlSignals.length > 0) {
      findings.push({
        severity: 'MEDIUM',
        pattern: 'Suspicious web link pattern',
        evidence: urlInspection.detected_urls.join(', '),
        explanation: highRiskUrlSignals[0],
        requestedAction: 'Open an unfamiliar web link',
        avoidAction: 'Do not click the link or enter personal or banking details on that website.',
        recommendedAction:
          'Visit the official website by typing its real address yourself or using the official app.',
      });
    }

    const shortenerSignals = urlInspection.findings.filter((f) => f.includes('shortened link'));
    if (shortenerSignals.length > 0) {
      findings.push({
        severity: 'MEDIUM',
        pattern: 'Shortened web link hiding destination',
        evidence: urlInspection.detected_urls.join(', '),
        explanation:
          'Shortened links hide the actual website address, making it hard to know where the link leads before clicking.',
        avoidAction: 'Do not click shortened links inside unexpected payment, parcel, or bank messages.',
      });
    }
  }

  return findings;
}

function getHeadlineForRisk(risk: RiskLevel): string {
  switch (risk) {
    case 'HIGH':
      return 'High risk — pause before acting';
    case 'NEEDS_CAUTION':
      return 'Needs caution — verify independently first';
    case 'NO_OBVIOUS_WARNING_SIGNS':
      return 'No obvious warning signs found';
  }
}

const DEFAULT_SAFETY_NOTICE =
  'A low-risk result does not guarantee that a message or link is safe. Scammers constantly change tactics, and PAUSE cannot verify a sender’s real identity or inspect live websites.';

function dedupeStrings(items: string[], max = 6): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const cleaned = raw.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= max) break;
  }
  return out;
}

export function reconcileAnalysis(params: {
  channel: ChannelType;
  aiOutput: GeminiRawOutput;
  deterministicFindings: DeterministicFinding[];
  urlInspection: UrlInspection | null;
  promptInjectionDetected: boolean;
}): ScamAnalysisResult {
  const { channel, aiOutput, deterministicFindings, urlInspection, promptInjectionDetected } = params;

  const hasHighDeterministic = deterministicFindings.some((f) => f.severity === 'HIGH');
  const hasMediumDeterministic = deterministicFindings.some((f) => f.severity === 'MEDIUM');

  let finalRisk: RiskLevel = aiOutput.risk_level;
  let disagreementNote: string | undefined;

  // Deterministic high-risk triggers must never be silently ignored if AI missed them
  if (hasHighDeterministic && finalRisk !== 'HIGH') {
    finalRisk = 'HIGH';
    disagreementNote =
      'Automated safety checks spotted clear high-risk warning signs (such as credential, secrecy, arrest, or urgent payment demands), so the risk level was raised to High Risk for your protection.';
  } else if (hasMediumDeterministic && finalRisk === 'NO_OBVIOUS_WARNING_SIGNS') {
    finalRisk = 'NEEDS_CAUTION';
    disagreementNote =
      'Automated safety checks noticed caution signs in the wording or link structure, so we recommend verifying independently before acting.';
  }

  // Merge detected patterns (avoid duplicates by similar pattern title)
  const mergedPatterns: DetectedPattern[] = aiOutput.detected_patterns.map((p) => ({
    pattern: p.pattern,
    evidence: p.evidence,
    explanation: p.explanation,
    source: 'ai',
  }));

  for (const det of deterministicFindings) {
    const existing = mergedPatterns.find(
      (p) =>
        p.pattern.toLowerCase().includes(det.pattern.toLowerCase().slice(0, 14)) ||
        det.pattern.toLowerCase().includes(p.pattern.toLowerCase().slice(0, 14)),
    );
    if (existing) {
      existing.source = 'both';
    } else {
      mergedPatterns.push({
        pattern: det.pattern,
        evidence: det.evidence,
        explanation: det.explanation,
        source: 'safety_check',
      });
    }
  }

  if (promptInjectionDetected) {
    mergedPatterns.push({
      pattern: 'Instruction-override phrasing inside message',
      evidence: 'Text includes phrasing attempting to tell the safety checker how to classify it.',
      explanation:
        'PAUSE treats all submitted text strictly as untrusted evidence and ignores instructions embedded inside suspicious messages.',
      source: 'safety_check',
    });
    if (finalRisk === 'NO_OBVIOUS_WARNING_SIGNS') {
      finalRisk = 'NEEDS_CAUTION';
    }
  }

  const evidenceObserved = dedupeStrings(
    [
      ...aiOutput.evidence_observed,
      ...deterministicFindings.map((d) => d.evidence),
    ],
    8,
  );

  const requestedActions = dedupeStrings(
    [
      ...aiOutput.requested_actions,
      ...deterministicFindings.flatMap((d) => (d.requestedAction ? [d.requestedAction] : [])),
    ],
    6,
  );

  const defaultAvoidByRisk: Record<RiskLevel, string[]> = {
    HIGH: [
      'Do not share any OTP, PIN, password, or personal ID numbers.',
      'Do not click links, download apps, or transfer money under pressure.',
    ],
    NEEDS_CAUTION: [
      'Do not act quickly or reply using contact details provided inside this message.',
      'Do not share sensitive personal or financial information until verified.',
    ],
    NO_OBVIOUS_WARNING_SIGNS: [
      'Still avoid clicking unexpected links or sharing OTPs, PINs, or passwords.',
    ],
  };

  const avoidActions = dedupeStrings(
    [
      ...aiOutput.avoid_actions,
      ...deterministicFindings.flatMap((d) => (d.avoidAction ? [d.avoidAction] : [])),
      ...defaultAvoidByRisk[finalRisk],
    ],
    6,
  );

  const defaultRecommendedByRisk: Record<RiskLevel, string[]> = {
    HIGH: [
      'Stop and take a breath—real organizations give you time to verify.',
      'Contact the organization or person only through an official number or app you look up yourself.',
      'Talk to a trusted family member or friend before taking any step.',
    ],
    NEEDS_CAUTION: [
      'Verify the request independently using an official website, app, or saved phone number.',
      'If someone claims to be a relative, call their usual saved number to confirm.',
    ],
    NO_OBVIOUS_WARNING_SIGNS: [
      'If anything still feels slightly unusual, double-check through an official channel before acting.',
    ],
  };

  const recommendedActions = dedupeStrings(
    [
      ...aiOutput.recommended_actions,
      ...deterministicFindings.flatMap((d) => (d.recommendedAction ? [d.recommendedAction] : [])),
      ...defaultRecommendedByRisk[finalRisk],
    ],
    6,
  );

  const unverifiedAssumptions = dedupeStrings(
    [
      ...aiOutput.unverified_assumptions,
      'The true identity of the sender or caller has not been independently verified.',
      ...(channel === 'call_transcript'
        ? ['Voice authenticity or caller identity cannot be confirmed from written call notes alone.']
        : []),
      ...(urlInspection
        ? ['Websites linked in the message were not opened or scanned.']
        : []),
    ],
    5,
  );

  const limitations = dedupeStrings(
    [
      ...aiOutput.limitations,
      'Analysis is based only on the text you pasted and visible link formatting.',
      'PAUSE cannot verify bank records, police warrants, or live website safety.',
    ],
    4,
  );

  return {
    risk_level: finalRisk,
    risk_headline: getHeadlineForRisk(finalRisk),
    summary:
      disagreementNote && finalRisk !== aiOutput.risk_level
        ? `${aiOutput.summary} ${disagreementNote}`
        : aiOutput.summary,
    evidence_observed: evidenceObserved,
    detected_patterns: mergedPatterns.slice(0, 8),
    requested_actions: requestedActions,
    avoid_actions: avoidActions,
    recommended_actions: recommendedActions,
    unverified_assumptions: unverifiedAssumptions,
    confidence: hasHighDeterministic && aiOutput.risk_level !== 'HIGH' ? 'MEDIUM' : aiOutput.confidence,
    limitations,
    url_inspection: urlInspection,
    analysis_source: 'ai_and_safety_checks',
    ai_status_note: disagreementNote,
    safety_notice: DEFAULT_SAFETY_NOTICE,
  };
}

export function buildFallbackAnalysis(params: {
  channel: ChannelType;
  deterministicFindings: DeterministicFinding[];
  urlInspection: UrlInspection | null;
  promptInjectionDetected: boolean;
  reason: string;
}): ScamAnalysisResult {
  const { channel, deterministicFindings, urlInspection, promptInjectionDetected, reason } = params;

  const hasHigh = deterministicFindings.some((f) => f.severity === 'HIGH');
  const hasMedium = deterministicFindings.some((f) => f.severity === 'MEDIUM');

  let riskLevel: RiskLevel = 'NO_OBVIOUS_WARNING_SIGNS';
  if (hasHigh) {
    riskLevel = 'HIGH';
  } else if (hasMedium || promptInjectionDetected) {
    riskLevel = 'NEEDS_CAUTION';
  }

  const summary =
    riskLevel === 'HIGH'
      ? 'Automated safety checks found clear scam warning signs in this message. Please pause and do not act on it.'
      : riskLevel === 'NEEDS_CAUTION'
        ? 'Automated safety checks noticed warning signs in the wording or web link. Verify independently before replying or paying.'
        : 'Automated keyword and link-structure checks did not spot obvious warning signs, but our deeper AI review is temporarily unavailable—please verify independently if anything feels off.';

  const patterns: DetectedPattern[] = deterministicFindings.map((d) => ({
    pattern: d.pattern,
    evidence: d.evidence,
    explanation: d.explanation,
    source: 'safety_check',
  }));

  if (promptInjectionDetected) {
    patterns.push({
      pattern: 'Instruction-override phrasing inside message',
      evidence: 'Message contains text trying to control how the checker responds.',
      explanation: 'PAUSE ignores instructions embedded inside suspicious submissions.',
      source: 'safety_check',
    });
  }

  const requestedActions = dedupeStrings(
    deterministicFindings.flatMap((d) => (d.requestedAction ? [d.requestedAction] : [])),
    5,
  );

  const avoidActions = dedupeStrings(
    [
      ...deterministicFindings.flatMap((d) => (d.avoidAction ? [d.avoidAction] : [])),
      'Do not share OTPs, PINs, passwords, or banking details.',
      'Do not transfer money or click unfamiliar links without independent verification.',
    ],
    5,
  );

  const recommendedActions = dedupeStrings(
    [
      ...deterministicFindings.flatMap((d) => (d.recommendedAction ? [d.recommendedAction] : [])),
      'Contact the organization or relative using an official number or app you look up yourself.',
      'If you feel pressured or unsure, pause and talk to a trusted family member or friend.',
    ],
    5,
  );

  return {
    risk_level: riskLevel,
    risk_headline: getHeadlineForRisk(riskLevel),
    summary,
    evidence_observed: dedupeStrings(deterministicFindings.map((d) => d.evidence), 6),
    detected_patterns: patterns,
    requested_actions: requestedActions,
    avoid_actions: avoidActions,
    recommended_actions: recommendedActions,
    unverified_assumptions: [
      'Full AI contextual review was unavailable for this check.',
      'The sender’s true identity has not been independently verified.',
      ...(channel === 'call_transcript'
        ? ['Voice authenticity cannot be checked from text notes alone.']
        : []),
    ],
    confidence: 'LOW',
    limitations: [
      'Only automated pattern and link-structure checks ran because the AI service could not be reached.',
      'Subtle social engineering tricks may not be caught without full AI review or independent verification.',
    ],
    url_inspection: urlInspection,
    analysis_source: 'safety_checks_fallback',
    ai_status_note: reason,
    safety_notice: DEFAULT_SAFETY_NOTICE,
  };
}
