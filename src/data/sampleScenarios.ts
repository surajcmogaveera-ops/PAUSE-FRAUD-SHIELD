import type { ChannelType } from '../shared/types.ts';

export interface SampleScenario {
  id: string;
  title: string;
  categoryLabel: string;
  channel: ChannelType;
  contextNote: string;
  content: string;
  expectedDemoOutcome: 'High risk' | 'Needs caution' | 'No obvious warning signs';
}

export const SAMPLE_SCENARIOS: SampleScenario[] = [
  {
    id: 'bank-kyc',
    title: 'Fake bank KYC suspension',
    categoryLabel: 'Bank / KYC',
    channel: 'bank_kyc',
    contextNote: 'Received by SMS from an unknown 10-digit mobile number',
    expectedDemoOutcome: 'High risk',
    content:
      'DEAR CUSTOMER, YOUR SBI BANK ACCOUNT WILL BE BLOCKED TODAY AT 5 PM DUE TO EXPIRED PAN KYC. UPDATE IMMEDIATELY AT http://sbi-kyc-verify-now.xyz/login AND ENTER YOUR OTP TO PREVENT SUSPENSION.',
  },
  {
    id: 'courier-fee',
    title: 'Fake parcel customs fee',
    categoryLabel: 'Courier',
    channel: 'courier',
    contextNote: 'Text message claiming a package is stuck',
    expectedDemoOutcome: 'High risk',
    content:
      'IndiaPost Alert: Your parcel IN8849201 could not be delivered due to incomplete address and pending Rs. 49 customs fee. Pay within 2 hours at https://bit.ly/parcel-release-pay or item will be returned.',
  },
  {
    id: 'digital-arrest',
    title: 'Digital arrest & police threat',
    categoryLabel: 'Phone call',
    channel: 'call_transcript',
    contextNote: 'Caller claimed to be from Mumbai Police / CBI Cyber Cell on a video call',
    expectedDemoOutcome: 'High risk',
    content:
      'Caller said: "An arrest warrant has been issued in your name because a parcel with illegal items was booked using your Aadhaar. You are now under digital arrest. Do not disconnect this video call and do not tell your family or anyone, or local police will arrest you within 1 hour. Transfer Rs. 85,000 to this RBI verification account to clear your name."',
  },
  {
    id: 'job-offer',
    title: 'Part-time job asking for fee',
    categoryLabel: 'Job offer',
    channel: 'job_offer',
    contextNote: 'WhatsApp message from an unknown HR recruiter',
    expectedDemoOutcome: 'High risk',
    content:
      'Hello! Congratulations, your profile is shortlisted for Amazon Home Review Part-Time Job. Earn Rs. 3,000 to Rs. 8,000 daily by liking products from home. Just pay a refundable Rs. 1,500 registration & training fee today via UPI to unlock your tasks.',
  },
  {
    id: 'investment-promise',
    title: 'Guaranteed high-return scheme',
    categoryLabel: 'Investment',
    channel: 'whatsapp',
    contextNote: 'Added to an unfamiliar WhatsApp VIP trading group',
    expectedDemoOutcome: 'High risk',
    content:
      'VIP Wealth Circle: Double your money in 7 days! Guaranteed 35% weekly profit with our AI crypto & institutional stock signals. Minimum deposit Rs. 10,000 today. Message Admin privately for the payment link — limited 5 seats left!',
  },
  {
    id: 'family-impersonation',
    title: 'Relative asking for urgent transfer',
    categoryLabel: 'WhatsApp',
    channel: 'whatsapp',
    contextNote: 'Message from a new number claiming to be my son',
    expectedDemoOutcome: 'Needs caution',
    content:
      'Hi Mom, my phone fell and broke so I am messaging from my friend’s number. Please do not call this number as the speaker is damaged. I need Rs. 28,000 urgently for a hospital deposit right now. Can you send it to this UPI ID and keep it quiet until I get home?',
  },
  {
    id: 'benign-bank-notice',
    title: 'Benign bank reminder (false-alarm test)',
    categoryLabel: 'SMS (Safe example)',
    channel: 'sms',
    contextNote: 'Routine message from official bank sender ID',
    expectedDemoOutcome: 'No obvious warning signs',
    content:
      'Reminder: Your monthly electricity bill auto-pay of Rs. 1,420 is scheduled for 12 May from account ending 4821. No action is needed. Bank staff will NEVER ask you for your OTP, PIN, or password.',
  },
];
