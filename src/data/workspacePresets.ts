import type { ConversationTurnInput, UpiInputMode } from '../shared/types.ts';

export interface ConversationPreset {
  id: string;
  title: string;
  subtitle: string;
  channel: 'whatsapp' | 'sms' | 'call_transcript';
  contextNote: string;
  messages: ConversationTurnInput[];
}

export const CONVERSATION_PRESETS: ConversationPreset[] = [
  {
    id: 'conv-escalating-arrest',
    title: 'Escalating courier-to-digital-arrest threat',
    subtitle: 'Starts as a normal parcel alert, escalates to CBI threat, secrecy, and transfer',
    channel: 'whatsapp',
    contextNote: 'Messages received over 25 minutes from an unknown business account',
    messages: [
      {
        id: 'm1',
        sender: 'sender',
        timestampLabel: '10:02 AM',
        text: 'Hello, this is FedEx Compliance Desk. A parcel booked under your Aadhaar number has been flagged at Mumbai Customs.',
      },
      {
        id: 'm2',
        sender: 'user',
        timestampLabel: '10:04 AM',
        text: 'I did not book any international parcel. This must be a mistake.',
      },
      {
        id: 'm3',
        sender: 'sender',
        timestampLabel: '10:06 AM',
        text: 'Connecting you to CBI Cyber Cell officer now. An arrest warrant is active. Do not disconnect or tell your family or anyone, keep this strictly confidential.',
      },
      {
        id: 'm4',
        sender: 'sender',
        timestampLabel: '10:11 AM',
        text: 'You must transfer Rs. 75,000 to this RBI verification account within 30 minutes to clear your name and avoid arrest.',
      },
    ],
  },
  {
    id: 'conv-job-escalation',
    title: 'Friendly HR outreach escalating to fee demand',
    subtitle: 'Starts polite, moves to easy daily income, ends with upfront UPI fee',
    channel: 'whatsapp',
    contextNote: 'Unknown recruiter on WhatsApp',
    messages: [
      {
        id: 'j1',
        sender: 'sender',
        timestampLabel: '2:15 PM',
        text: 'Hi! Are you currently open to flexible remote part-time opportunities?',
      },
      {
        id: 'j2',
        sender: 'user',
        timestampLabel: '2:18 PM',
        text: 'Yes, what kind of role is it?',
      },
      {
        id: 'j3',
        sender: 'sender',
        timestampLabel: '2:21 PM',
        text: 'You can earn Rs. 4,500 daily liking merchant listings from home. Just pay a refundable Rs. 1,500 registration fee via UPI within 1 hour to activate your task dashboard.',
      },
    ],
  },
  {
    id: 'conv-benign-support',
    title: 'Benign clinic appointment chat',
    subtitle: 'Safe scheduling conversation without urgency or financial demands',
    channel: 'whatsapp',
    contextNote: 'Saved clinic contact',
    messages: [
      {
        id: 'b1',
        sender: 'sender',
        timestampLabel: '9:30 AM',
        text: 'Good morning! Your annual eye checkup is scheduled for Saturday at 11:00 AM.',
      },
      {
        id: 'b2',
        sender: 'user',
        timestampLabel: '9:35 AM',
        text: 'Thanks, can we move it to 11:30 AM instead?',
      },
      {
        id: 'b3',
        sender: 'sender',
        timestampLabel: '9:37 AM',
        text: 'Sure, updated to 11:30 AM Saturday. No advance payment needed—you can pay at the reception desk after your visit.',
      },
    ],
  },
];

export interface UpiPreset {
  id: string;
  title: string;
  inputMode: UpiInputMode;
  contextNote: string;
  content: string;
}

export const UPI_PRESETS: UpiPreset[] = [
  {
    id: 'upi-olx-collect',
    title: 'Marketplace buyer collect-request refund trap',
    inputMode: 'message',
    contextNote: 'Buyer on classifieds site claiming to send advance payment',
    content:
      'I am an army officer buying your dining table. I sent a Rs. 15,000 payment request on PhonePe—just open the pending collect request and enter your UPI PIN to receive Rs. 15,000 in your account right now.',
  },
  {
    id: 'upi-uri-cashback',
    title: 'Fake cashback link embedding upi://pay',
    inputMode: 'upi_link',
    contextNote: 'SMS claiming cashback reward',
    content:
      'Congratulations! Claim your Rs. 2,999 electricity cashback within 20 minutes by opening: upi://pay?pa=cashback-verify@okaxis&pn=ElectricityReward&am=2999&tn=VerifyCashback',
  },
  {
    id: 'upi-qr-refund',
    title: 'QR scan to "receive" courier refund',
    inputMode: 'qr_text',
    contextNote: 'Support caller sent a QR image on WhatsApp',
    content:
      'Customer care told me to scan their QR code (`upi://pay?pa=refunddesk99@ybl&pn=CourierRefund&am=1999`) and enter my UPI PIN so the Rs. 1,999 parcel refund gets credited immediately.',
  },
];
