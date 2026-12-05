import type {
  ActiveSessionAnalysis,
  VerificationPlan,
  VerificationStep,
} from './types.ts';

function inferClaimedIdentity(session: ActiveSessionAnalysis): string {
  if (session.contextNote.trim()) {
    return session.contextNote.trim();
  }

  const text = session.rawText.toLowerCase();
  if (/\b(?:cbi|police|cyber cell|warrant|digital arrest|customs)\b/i.test(text)) {
    return 'Law enforcement, CBI, police, or customs authority';
  }
  if (/\b(?:sbi|hdfc|icici|axis|rbi|bank|kyc|pan)\b/i.test(text)) {
    return 'Bank or KYC verification team';
  }
  if (/\b(?:indiapost|fedex|dhl|bluedart|parcel|courier|delivery)\b/i.test(text)) {
    return 'Courier or parcel delivery service';
  }
  if (/\b(?:mom|dad|son|daughter|brother|sister|relative|friend)\b/i.test(text)) {
    return 'Family member or friend from a new number';
  }
  if (/\b(?:upi|refund|cashback|paytm|phonepe|gpay)\b/i.test(text)) {
    return 'Payment, refund, or buyer/seller contact';
  }
  if (/\b(?:job|hr|recruiter|salary|investment|crypto|trading)\b/i.test(text)) {
    return 'Employer, recruiter, or investment group';
  }

  return 'Unverified sender or caller';
}

function getIndependentVerificationStep(
  session: ActiveSessionAnalysis,
  claimedIdentity: string,
): string {
  const lower = `${claimedIdentity} ${session.rawText}`.toLowerCase();

  if (/\b(?:cbi|police|warrant|digital arrest|cyber)\b/i.test(lower)) {
    return 'Hang up immediately. Look up your local police station or call India’s cyber helpline 1930 independently—real police never conduct arrests over video calls.';
  }
  if (/\b(?:bank|kyc|pan|rbi|sbi|hdfc|icici|axis)\b/i.test(lower)) {
    return 'Open your official banking app directly (never from a message link) or call the official phone number printed on the back of your debit/credit card.';
  }
  if (/\b(?:courier|parcel|indiapost|fedex|dhl)\b/i.test(lower)) {
    return 'Open the official courier website or app by typing its address yourself and check your tracking number there.';
  }
  if (/\b(?:family|relative|mom|dad|son|daughter)\b/i.test(lower)) {
    return 'Call your relative on their original saved phone number—or contact another family member—before sending any money.';
  }
  if (/\b(?:upi|refund|cashback)\b/i.test(lower)) {
    return 'Open your UPI app directly to check transaction history. Remember: receiving money never requires entering your UPI PIN or approving a collect request.';
  }

  return 'Find the organization’s or person’s official phone number or website independently—never use phone numbers or links provided inside the suspicious message.';
}

export function buildVerificationPlan(session: ActiveSessionAnalysis): VerificationPlan {
  const { result } = session;
  const claimedIdentity = inferClaimedIdentity(session);

  const steps: VerificationStep[] = [
    {
      id: 'step-claim',
      stepNumber: 1,
      category: 'identity_claim',
      title: 'Identify what the sender claims',
      instruction: `The sender appears to present as: "${claimedIdentity}". Remember that caller IDs, display names, and profile photos can be imitated—PAUSE has not verified this identity.`,
    },
    {
      id: 'step-warnings',
      stepNumber: 2,
      category: 'warning_sign',
      title: 'Review the detected warning signs',
      instruction:
        result.detected_patterns.length > 0
          ? `Spot-check these specific flags before replying: ${result.detected_patterns
              .slice(0, 3)
              .map((p) => p.pattern)
              .join('; ')}.`
          : 'Even when no obvious scam pattern appears, confirm why this person is contacting you unexpectedly.',
    },
    {
      id: 'step-independent',
      stepNumber: 3,
      category: 'independent_check',
      title: 'Verify through an independent channel',
      instruction: getIndependentVerificationStep(session, claimedIdentity),
      criticalGuardrail: 'Never call back a phone number or open a web link given inside the suspicious message.',
    },
    {
      id: 'step-protect-secrets',
      stepNumber: 4,
      category: 'guardrail',
      title: 'Confirm zero secrets or remote apps are shared',
      instruction:
        'Confirm you have NOT shared any OTP, ATM/UPI PIN, password, Aadhaar/PAN photo, or installed screen-sharing apps like AnyDesk or TeamViewer.',
      criticalGuardrail: 'Legitimate staff never ask for OTPs, PINs, or remote access.',
    },
    {
      id: 'step-pause-payment',
      stepNumber: 5,
      category: 'guardrail',
      title: 'Hold all payments until verified',
      instruction:
        'Do not transfer money to "clear" a legal case, unlock a parcel, claim a refund, or secure a job—even if the sender threatens an urgent deadline.',
    },
    {
      id: 'step-trusted-person',
      stepNumber: 6,
      category: 'independent_check',
      title: 'Talk to someone you trust',
      instruction:
        'If anyone tells you to keep the call secret or stay on the line, hang up and show this summary to a family member or trusted friend.',
    },
  ];

  return {
    claimedIdentity,
    riskLevel: result.risk_level,
    summary: result.summary,
    steps,
    finalPrecautions: Array.from(
      new Set([...result.recommended_actions, ...result.avoid_actions]),
    ).slice(0, 5),
    boundaryNotice:
      'Important: PAUSE never verifies real identities, bank accounts, phone numbers, or organizations, and never contacts senders automatically. You remain in full control of verification.',
  };
}
