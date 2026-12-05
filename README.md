# PAUSE 2.0 — AI Scam Intelligence Platform

**Pause. Check. Protect.**

PAUSE 2.0 transforms **PAUSE — Your Pre-Scam Safety Shield** into an eight-workspace, multi-modal AI scam intelligence and prevention platform designed specifically for **Stage 1 — The Approach**. Before a user clicks a suspicious link, approves a UPI collect request, scans a QR code, or follows instructions in a threatening chat, PAUSE helps surface exact evidence, explain warning tactics in plain English, and guide independent verification.

---

## Core Preserved Guarantees

- All 8 suspicious-content channels (`sms`, `whatsapp`, `email`, `url`, `bank_kyc`, `courier`, `job_offer`, `call_transcript`)
- All 7 synthetic sample scenarios (including benign false-alarm calibration)
- Server-side Gemini (`gemini-4-hydrogen`) structured JSON analysis + Zod validation
- Deterministic high-risk safety rules that override unsafe AI outputs
- Static zero-fetch URL inspection (never opens or crawls submitted links)
- Prompt-injection isolation & honest fallback mode when AI is unavailable
- In-memory only: zero database storage of submitted scams, links, or uploaded images

---

## PAUSE 2.0 Workspaces & Systems

1. **Home Dashboard**: Platform overview, active in-memory session bridge, quick-launch cards, and Stage 1 scam guidance.
2. **Message Analysis**: Single-message, link, and call-note screener across all 8 channels and 7 sample scenarios.
3. **Multi-Modal Scam Intelligence**: Upload up to 3 PNG, JPEG, or WebP screenshots or QR-code images alongside text; validates magic-byte signatures and pixel dimensions, extracts screenshot text via Gemini Vision, decodes QR payloads locally via `jsqr` (`pngjs` / `jpeg-js` on server, `<canvas>` on client), and correlates evidence without duplicates while preserving original sources.
4. **Conversation Intelligence Engine**: Chronological multi-message timeline analyzer detecting urgency, secrecy, impersonation, OTP pressure, and financial escalation across turns.
5. **Indian UPI & Payment Safety Analyzer**: Parses `upi://pay` URIs, VPA handles, collect requests, refund traps, and QR/PIN demands without connecting to bank accounts or initiating transactions.
6. **Explainable Scam Intelligence Graph**: Interactive SVG node-edge graph connecting source evidence, suspicious phrases, tactics, requested actions, URLs, URL indicators, risk level, and precautions—paired with an accessible text relationship view.
7. **Guided Verification Assistant**: Step-by-step interactive in-memory safety checklist tailored to the sender's claimed identity, with explicit non-verification guardrails.
8. **Live Evaluation & Reliability Dashboard**: Streams live Gemini benchmark runs across a 14-case synthetic dataset (scam, UPI, prompt injection, OCR, and benign cases), reporting Confusion Matrix (`TP/FP/TN/FN`), Precision, Recall, F1, FPR, FNR, average latency, AI failure rate, and fallback frequency.

---

## Architecture & Security Safeguards

- **Server-only Secrets:** `GEMINI_API_KEY` stays strictly in `process.env` on the Express server.
- **Image Upload Hardening:** Binary magic-byte checks (`PNG`, `JPEG`, `WebP`), MIME-to-signature matching, 4 MB file limit, 4096px dimension cap, 12MP pixel cap, and zero file execution or disk storage.
- **Rate Limiting & Timeouts:** Sliding-window per-IP rate limiting on AI routes, bounded concurrency on live benchmarks, request timeouts, and cancellation via `AbortController`.
- **No SSRF:** Extracted URLs and decoded QR destinations are inspected strictly as strings and never fetched.

---

## Setup, Build & Testing

```bash
bun install --frozen-lockfile
bun run dev       # Starts Express + Vite on http://localhost:3000
bun run lint      # TypeScript check (tsc --noEmit)
bun run build     # Production client bundle (vite build)
bun test          # Runs all unit, API, security, and UI tests (tests/*.test.ts)
NODE_ENV=production bun start
```
