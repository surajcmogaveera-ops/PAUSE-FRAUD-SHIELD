import {
  type UpiAnalysisRequest,
  type UpiAnalysisResult,
  type UpiParsedDetails,
} from '../../shared/types.ts';
import { analyzeSubmission, type AiClient } from '../geminiAnalyzer.ts';

const UPI_VPA_REGEX = /\b[a-z0-9._-]{2,64}@[a-z]{2,20}\b/gi;
const UPI_URI_REGEX = /upi:\/\/pay\?[^\s<>"{}|\\^`[\]]+/i;

export function parseUpiDetails(content: string, inputMode: UpiAnalysisRequest['inputMode']): {
  details: UpiParsedDetails;
  upiRedFlags: string[];
} {
  const uriMatch = UPI_URI_REGEX.exec(content);
  const vpaMatches = Array.from(new Set((content.match(UPI_VPA_REGEX) ?? []).map((v) => v.toLowerCase()))).slice(0, 5);

  let payeeName: string | null = null;
  let amount: string | null = null;
  let transactionNote: string | null = null;

  if (uriMatch) {
    try {
      const parsed = new URL(uriMatch[0]);
      const pa = parsed.searchParams.get('pa');
      if (pa && !vpaMatches.includes(pa.toLowerCase())) {
        vpaMatches.unshift(pa.toLowerCase());
      }
      payeeName = parsed.searchParams.get('pn');
      amount = parsed.searchParams.get('am');
      transactionNote = parsed.searchParams.get('tn');
    } catch {
      // Ignore malformed URI parameters
    }
  }

  const lower = content.toLowerCase();
  const upiRedFlags: string[] = [];

  let paymentPattern: UpiParsedDetails['payment_pattern'] = 'general_payment';
  let patternExplanation =
    'Standard UPI payments send money from your account when you approve them with your UPI PIN.';

  const mentionsPinOrOtp =
    /\b(?:enter|share|type|confirm|give)\b[^.!?\n]{0,45}\b(?:upi pin|mpin|pin|otp)\b/i.test(content) &&
    !/\b(?:never|do not|don't)\s+(?:enter|share)\b/i.test(content);

  const mentionsRefundTrap =
    /\b(?:refund|cashback|prize|lottery|reimbursement|claim|receive money|credit)\b/i.test(lower) &&
    /\b(?:upi|pin|collect|approve|scan|qr|link|pay)\b/i.test(lower);

  const mentionsCollectRequest =
    /\b(?:collect request|payment request|accept request|approve request|pending request)\b/i.test(lower);

  const mentionsQr = inputMode === 'qr_text' || /\b(?:qr code|scan qr|scan code)\b/i.test(lower);

  if (mentionsPinOrOtp) {
    paymentPattern = 'pin_or_otp_prompt';
    patternExplanation =
      'No one ever needs your UPI PIN or OTP for you to receive money. Entering your PIN authorizes money to leave your account.';
    upiRedFlags.push('Asks you to enter or share a UPI PIN or OTP.');
  } else if (mentionsRefundTrap) {
    paymentPattern = 'refund_claim';
    patternExplanation =
      'Scammers claim you are receiving a refund, cashback, or prize, then trick you into approving a collect request or scanning a pay QR code.';
    upiRedFlags.push('Pairs a refund, prize, or reimbursement claim with a UPI approval, QR scan, or link.');
  } else if (mentionsCollectRequest) {
    paymentPattern = 'collect_request';
    patternExplanation =
      'A UPI collect request asks you to PAY money to the requester. Approving it with your UPI PIN deducts money from your bank account.';
    upiRedFlags.push('Mentions an incoming UPI collect/approval request.');
  } else if (mentionsQr) {
    paymentPattern = 'qr_scan';
    patternExplanation =
      'Scanning a UPI QR code and entering your UPI PIN always sends money out—you never scan a QR code to receive money.';
    upiRedFlags.push('Involves scanning a QR code for a payment or refund.');
  } else if (uriMatch || inputMode === 'upi_link') {
    paymentPattern = 'upi_link';
    patternExplanation =
      'Clicking a `upi://pay` link opens your UPI app pre-filled to send money to the listed recipient.';
    upiRedFlags.push('Contains a direct `upi://pay` payment intent link.');
  }

  if (/\b(?:urgent|immediately|within \d+ (?:min|minute|hour)|expires|block|suspend)\b/i.test(lower)) {
    upiRedFlags.push('Uses artificial urgency to pressure you into approving a payment quickly.');
  }

  if (/\b(?:verification|rbi|customs|kyc|registration|security deposit|processing fee)\b/i.test(lower)) {
    upiRedFlags.push('Claims a payment is needed for KYC, verification, customs, or a job registration fee.');
  }

  return {
    details: {
      has_upi_uri: Boolean(uriMatch),
      detected_vpas: vpaMatches,
      payee_name: payeeName,
      amount,
      transaction_note: transactionNote,
      payment_pattern: paymentPattern,
      pattern_explanation: patternExplanation,
    },
    upiRedFlags,
  };
}

const DEFAULT_UPI_SAFETY_RULES = [
  'Never enter your UPI PIN or share an OTP to "receive" money, refunds, or cashback.',
  'Decline any unexpected UPI collect request from an unknown person or business.',
  'Never scan a QR code sent on WhatsApp or SMS to accept a refund or prize.',
  'Verify any buyer, courier, or customer-care payment claim using an independently searched official number.',
];

export async function analyzeUpiPayment(
  input: UpiAnalysisRequest,
  customAiClient?: AiClient | null,
): Promise<UpiAnalysisResult> {
  const { details, upiRedFlags } = parseUpiDetails(input.content, input.inputMode);

  const enrichedContext = [
    input.contextNote?.trim(),
    `UPI analysis mode: ${input.inputMode}. Detected payment pattern: ${details.payment_pattern}.`,
    details.detected_vpas.length > 0 ? `Detected UPI IDs: ${details.detected_vpas.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const baseResult = await analyzeSubmission(
    {
      channel: 'bank_kyc',
      content: input.content,
      contextNote: enrichedContext,
    },
    customAiClient,
  );

  let finalRisk = baseResult.risk_level;
  if (
    (details.payment_pattern === 'pin_or_otp_prompt' ||
      details.payment_pattern === 'refund_claim' ||
      upiRedFlags.length >= 2) &&
    finalRisk !== 'HIGH'
  ) {
    finalRisk = 'HIGH';
  } else if (upiRedFlags.length >= 1 && finalRisk === 'NO_OBVIOUS_WARNING_SIGNS') {
    finalRisk = 'NEEDS_CAUTION';
  }

  const mergedAvoid = Array.from(
    new Set([
      ...baseResult.avoid_actions,
      'Do not enter your UPI PIN or approve unknown collect requests.',
      'Do not share OTPs or click unverified payment links.',
    ]),
  ).slice(0, 6);

  const mergedRecommended = Array.from(
    new Set([
      ...baseResult.recommended_actions,
      'Check your UPI app directly (not via a link) and decline unexpected collect requests.',
      'If money was already lost, call India’s cybercrime helpline 1930 immediately.',
    ]),
  ).slice(0, 6);

  return {
    ...baseResult,
    risk_level: finalRisk,
    risk_headline:
      finalRisk === 'HIGH'
        ? 'High payment risk — do not approve or enter UPI PIN'
        : finalRisk === 'NEEDS_CAUTION'
          ? 'Payment caution — verify recipient before approving'
          : baseResult.risk_headline,
    avoid_actions: mergedAvoid,
    recommended_actions: mergedRecommended,
    upi_details: details,
    upi_red_flags: upiRedFlags,
    payment_safety_rules: DEFAULT_UPI_SAFETY_RULES,
  };
}
