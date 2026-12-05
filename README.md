# 🛡️ PAUSE 2.0 — Your Pre-Scam Safety Shield

### Pause. Check. Verify. Protect.

**An evidence-first, AI-powered scam intelligence and prevention platform designed to help people identify scams before they lose money, share sensitive information, or become victims of digital fraud.**

[![Live Demo](https://img.shields.io/badge/Live-Demo-brightgreen)](https://pause-your-pre-scam-safety-shield.ai.studio/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-blue)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB)](https://react.dev/)
[![Bun](https://img.shields.io/badge/Package_Manager-Bun-fbf0df)](https://bun.sh/)
[![Tests](https://img.shields.io/badge/Tests-55_Passing-success)](#testing-and-quality-assurance)
[![License](https://img.shields.io/badge/License-MIT-blue)](LICENSE)

---

## 🌐 Live Application

**Live Demo:** https://pause-your-pre-scam-safety-shield.ai.studio/

**GitHub Repository:** https://github.com/surajcmogaveera-ops/PAUSE-FRAUD-SHIELD

---

## 📌 Table of Contents

- [The Problem](#-the-problem)
- [Our Solution](#-our-solution)
- [Core Philosophy](#-core-philosophy)
- [Platform Workspaces](#-platform-workspaces)
- [Key Features](#-key-features)
- [System Architecture](#-system-architecture)
- [Technology Stack](#-technology-stack)
- [Security and Privacy](#-security-and-privacy)
- [Installation and Setup](#-installation-and-setup)
- [Environment Variables](#-environment-variables)
- [Available Commands](#-available-commands)
- [API Overview](#-api-overview)
- [Testing and Quality Assurance](#-testing-and-quality-assurance)
- [Evaluation and Metrics](#-evaluation-and-metrics)
- [Current Limitations](#-current-limitations)
- [Future Improvements](#-future-improvements)
- [Contributing](#-contributing)
- [Disclaimer](#-disclaimer)
- [Acknowledgements](#-acknowledgements)

---

## 🚨 The Problem

Digital scams are becoming increasingly sophisticated.

Fraudsters exploit urgency, fear, impersonation, social engineering, and artificial intelligence to manipulate people into taking actions that compromise their financial and personal security.

Common examples include:

- Fake bank KYC and account-blocking messages.
- Fraudulent UPI payment requests.
- QR-code payment scams.
- Fake courier delivery notifications.
- Job and investment scams.
- Phishing emails and malicious links.
- Digital arrest threats.
- AI-generated impersonation and voice scams.
- OTP and account-verification fraud.
- Multi-message social engineering attacks.

Traditional scam detection tools often focus on identifying suspicious links or known fraudulent numbers.

However, modern scams frequently use new domains, convincing identities, and carefully constructed conversations.

**The real challenge is not simply identifying a suspicious message. It is helping people understand why something is suspicious before they act.**

---

## 💡 Our Solution

PAUSE 2.0 is an AI-powered scam intelligence platform that helps users investigate suspicious digital interactions before taking action.

Users can submit suspicious messages, emails, URLs, conversation screenshots, QR codes, payment requests, call transcripts, and documents.

The platform combines:

- Artificial intelligence analysis.
- Deterministic safety rules.
- Multimodal evidence extraction.
- Conversation intelligence.
- UPI payment safety analysis.
- Explainable threat intelligence.
- Independent verification guidance.
- Reliability evaluation.

Instead of simply returning a scam probability, PAUSE attempts to explain the evidence behind its assessment and recommend safer next steps.

**Our objective: Stop scams before financial or personal information loss occurs.**

---

## 🎯 Core Philosophy

PAUSE follows three fundamental principles:

### 1. Evidence First

Every risk assessment should be supported by identifiable evidence, suspicious patterns, or explainable indicators.

### 2. Safety Before AI Confidence

Critical safety rules must take priority over potentially incorrect AI-generated conclusions.

### 3. Verify Independently

PAUSE guides users toward independent verification instead of encouraging them to trust an unknown sender or an AI-generated verdict blindly.

---

## 🧩 Platform Workspaces

PAUSE 2.0 is organized into eight major workspaces.

### 1. Home Dashboard

The central platform interface.

Features:
- Platform overview.
- Workspace navigation.
- Quick access to security tools.
- Scam-awareness guidance.
- Session-level state management.

### 2. Message Analysis

Analyzes suspicious digital communications.

Supported channels:

| Channel | Examples |
|---|---|
| SMS | Bank and payment alerts |
| WhatsApp | Suspicious forwarded messages |
| Email | Phishing and impersonation |
| Website URLs | Suspicious website addresses |
| Bank/KYC | Account verification threats |
| Courier | Fake delivery notifications |
| Job offers | Employment and recruitment scams |
| Call transcripts | Suspicious phone conversations |

Includes synthetic demonstration scenarios and structured risk assessments.

### 3. Multimodal Scam Intelligence

Combines text and image evidence.

Features:
- Screenshot analysis.
- QR-code image analysis.
- OCR-based evidence extraction.
- Text and image correlation.
- Image validation.
- Multiple-image submission.

Supported image formats:
- PNG
- JPEG
- WebP

The platform can process up to three images in a multimodal submission.

### 4. Conversation Intelligence Engine

Investigates suspicious conversations across multiple messages.

Detects patterns such as:
- Increasing urgency.
- Requests for secrecy.
- Identity impersonation.
- OTP pressure.
- Financial escalation.
- Manipulative conversation patterns.

The engine analyzes chronological context rather than treating every message as an isolated event.

### 5. Indian UPI and Payment Safety Analyzer

Provides specialized analysis for Indian digital payment scenarios.

Features:
- UPI URI inspection.
- VPA identification.
- Collect-request analysis.
- Refund-related scam indicators.
- QR-code destination inspection.
- UPI PIN safety warnings.

The analyzer helps users understand suspicious payment instructions without connecting to their bank accounts or initiating transactions.

### 6. Explainable Scam Intelligence Graph

Transforms suspicious activity into an interactive evidence relationship graph.

Connects:
- Original evidence.
- Suspicious phrases.
- Social-engineering tactics.
- Requested actions.
- URLs.
- URL indicators.
- Risk assessments.
- Safety precautions.

An accessible text-based relationship view complements the visual graph.

### 7. Guided Verification Assistant

Provides structured verification guidance.

Features:
- Step-by-step safety checklist.
- Claimed-identity verification guidance.
- Independent verification recommendations.
- Action-oriented safety instructions.
- Explicit verification limitations.

The assistant does not claim that an identity is verified simply because an AI model says so.

### 8. Live Evaluation and Reliability Dashboard

Evaluates scam-detection reliability using synthetic benchmark scenarios.

Features:
- Live benchmark execution.
- Case-by-case results.
- Confusion matrix.
- Precision and recall.
- F1 score.
- False-positive rate.
- False-negative rate.
- Average latency.
- AI failure rate.
- Fallback frequency.

The benchmark includes scam, UPI, prompt-injection, multimodal, and benign scenarios.

---

## ⚙️ Additional Intelligence Systems

The platform also integrates specialized backend systems supporting its workspaces.

| System | Purpose |
|---|---|
| Gemini Decision Evaluation | Structured decision scoring |
| Document Threat Analyzer | Suspicious document analysis |
| Document Question Answering | Questions about uploaded documents |
| Google Search Verification | External claim verification |
| Scam Advisor | Multi-turn safety assistance |
| Live Voice Bridge | Voice interaction infrastructure |
| Benchmark Runner | Automated reliability evaluation |

These systems extend PAUSE beyond conventional message classification.

---

## 🏗️ System Architecture

PAUSE uses a full-stack TypeScript architecture.

```text
                    USER
                      |
                      v
             React 19 Frontend
                      |
                      v
              Express API Server
                      |
          +-----------+-----------+
          |           |           |
          v           v           v
       Zod       Rate Limiter   Security
     Validation                 Controls
          |
          v
      Analysis Router
          |
    +-----+-------------------------+
    |     |             |           |
    v     v             v           v
  Gemini Multimodal   UPI       Conversation
  Analysis Processing Analysis   Analysis
    |     |             |           |
    +-----+-------------+-----------+
                      |
                      v
             Evidence Processing
                      |
                      v
            Deterministic Safety
                  Evaluation
                      |
                      v
             Structured Results
                      |
                      v
             React Dashboard
```

### Architecture Principles

- Client-server separation.
- Server-side AI integration.
- Structured request validation.
- Modular analysis services.
- Deterministic safety checks.
- Explicit error handling.
- Bounded API execution.
- Privacy-conscious processing.

---

## 🛠️ Technology Stack

| Category | Technology |
|---|---|
| Frontend | React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| Build Tool | Vite |
| Backend | Node.js |
| API Framework | Express.js |
| Package Manager | Bun |
| AI Integration | Google Gemini API |
| AI SDK | @google/genai |
| Validation | Zod |
| QR Processing | jsQR |
| Image Processing | pngjs, jpeg-js |
| Icons | Lucide React |
| Animation | Motion |
| 3D Graphics | Three.js |
| Testing | Node.js Test Runner, tsx |
| CI | GitHub Actions |

---

## 🔐 Security and Privacy

Security is a fundamental part of PAUSE.

### 1. Server-Side API Key Protection

- Gemini API keys remain on the server.
- Secrets are accessed through environment variables.
- API keys are not intended to be exposed in frontend code.

### 2. Input Validation

- Zod-based request validation.
- Structured input schemas.
- JSON payload size limits.
- Invalid requests rejected before analysis.

### 3. Image Upload Security

- PNG, JPEG, and WebP signature validation.
- MIME-to-signature matching.
- Upload size restrictions.
- Image dimension limits.
- Pixel-count restrictions.
- No uploaded-file execution.

### 4. URL Inspection Safety

Submitted URLs and decoded QR destinations are inspected as strings.

The platform's static URL inspection does not automatically open or crawl submitted destinations.

This reduces the risk of server-side request forgery through untrusted URLs.

### 5. Rate Limiting

The application uses per-IP rate limiting to reduce excessive requests.

Benchmark execution also has a stricter rate limit.

### 6. Prompt-Injection Protection

Suspicious content is treated as untrusted input.

AI-generated conclusions are subject to validation and deterministic safety rules.

### 7. Privacy-Conscious Processing

- No application database is used to persist submitted scam content.
- Uploaded content is processed in memory.
- No automatic financial transactions.
- No direct bank-account connections.

**Important:** External AI providers and verification services may process information submitted to their APIs. Users should avoid submitting passwords, OTPs, complete account numbers, or other sensitive personal information.

---

## 🚀 Installation and Setup

### Prerequisites

Install the following:

- [Git](https://git-scm.com/)
- [Bun](https://bun.sh/)
- [Google AI Studio API Key](https://aistudio.google.com/)

### Step 1: Clone the Repository

```bash
git clone https://github.com/surajcmogaveera-ops/PAUSE-FRAUD-SHIELD.git

cd PAUSE-FRAUD-SHIELD
```

### Step 2: Install Dependencies

Use Bun because the repository includes a committed `bun.lock` file.

```bash
bun install --frozen-lockfile
```

### Step 3: Configure Environment Variables

Create a `.env` file in the project root.

```env
GEMINI_API_KEY=your_gemini_api_key
APP_URL=http://localhost:3000
PORT=3000
```

Never commit your actual `.env` file or API keys.

### Step 4: Start Development Server

```bash
bun run dev
```

Open:

```text
http://localhost:3000
```

### Step 5: Production Build

```bash
bun run build
```

### Step 6: Run Production Server

```bash
NODE_ENV=production bun run start
```

---

## 🔑 Environment Variables

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | For live Gemini features | Server-side Gemini API authentication |
| `PORT` | No | Server port; defaults to 3000 |
| `APP_URL` | Deployment-dependent | Application's hosted URL |
| `NODE_ENV` | No | Runtime environment |

The `.env.example` file provides a starting template.

Some analysis and safety behavior can operate through deterministic or fallback paths when AI services are unavailable. Live AI-powered features require the relevant provider configuration.

---

## 📡 Available Commands

| Command | Description |
|---|---|
| `bun install --frozen-lockfile` | Install locked dependencies |
| `bun run dev` | Start development server |
| `bun run lint` | Run TypeScript checks |
| `bun run build` | Build production frontend |
| `bun test` | Run the test suite |
| `bun run test` | Run the configured test script |
| `bun run start` | Start production server |
| `bun run preview` | Preview the Vite build |

---

## 🔌 API Overview

The Express backend exposes structured API endpoints.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/analyze` | Core scam analysis |
| POST | `/api/analyze/multimodal` | Screenshot and QR analysis |
| POST | `/api/analyze/conversation` | Conversation intelligence |
| POST | `/api/analyze/upi` | UPI payment safety |
| POST | `/api/decisions/evaluate` | Decision evaluation |
| POST | `/api/documents/analyze` | Document threat analysis |
| POST | `/api/documents/ask` | Document question answering |
| POST | `/api/search/verify` | External claim verification |
| POST | `/api/advisor/chat` | Scam advisor |
| GET | `/api/evaluate/dataset` | Benchmark dataset metadata |
| POST | `/api/evaluate/run` | Live benchmark execution |

### Health Check Example

```bash
curl http://localhost:3000/api/health
```

Expected response:

```json
{
  "ok": true
}
```

API requests are validated using structured schemas before processing.

---

## 🧪 Testing and Quality Assurance

PAUSE includes an automated testing suite covering important application behavior.

### Current Test Results

| Metric | Result |
|---|---:|
| Original tests | 32 |
| Additional tests | 23 |
| Total tests | 55 |
| Passing tests | 55 |

### Test Coverage

| Coverage Metric | Before | After |
|---|---:|---:|
| Statements | 54.26% | 56.52% |
| Lines | 54.26% | 56.52% |
| Branches | 63.64% | 68.69% |
| Functions | 57.81% | 60.62% |

### Testing Areas

The suite covers:

- Deterministic safety behavior.
- API integration.
- Request and response schemas.
- Scam analyzers.
- Error handling.
- Service-level user journeys.
- Input validation.
- Fallback behavior.

### Verification Commands

```bash
bun install --frozen-lockfile

bun run lint

bun run build

bun test
```

### Continuous Integration

A GitHub Actions workflow has been added to support automated repository verification.

The intention is to catch regressions and maintain consistent code quality as the project evolves.

### Testing Transparency

The 55 passing tests are automated tests, not 55 browser-driven end-to-end scenarios.

The current project still has areas requiring additional verification, including browser interactions, performance testing, and live AI-provider success paths.

---

## 📊 Evaluation and Reliability Metrics

PAUSE includes a synthetic benchmark evaluation system.

The evaluation dashboard reports:

| Metric | Meaning |
|---|---|
| True Positive | Correctly identified scam |
| False Positive | Benign content incorrectly flagged |
| True Negative | Correctly identified benign content |
| False Negative | Scam incorrectly classified as benign |
| Precision | Accuracy of positive classifications |
| Recall | Proportion of actual scams detected |
| F1 Score | Balance between precision and recall |
| FPR | False-positive rate |
| FNR | False-negative rate |
| Latency | Time required for analysis |
| AI Failure Rate | Frequency of AI execution failures |
| Fallback Frequency | Frequency of fallback execution |

These metrics help evaluate reliability beyond simply demonstrating successful AI responses.

Benchmark results should be interpreted within the limits of the synthetic dataset and should not be treated as proof of real-world fraud-detection accuracy.

---

## ⚠️ Current Limitations

PAUSE is an evolving security-oriented prototype.

Known limitations include:

- Browser-driven end-to-end testing is not yet comprehensive.
- Performance and load testing require additional work.
- Live AI-provider success paths need broader testing.
- Synthetic benchmark results do not establish real-world detection accuracy.
- AI-generated assessments can be incorrect.
- External verification availability depends on provider services.
- The application does not directly contact banks or block financial transactions.

These limitations are documented to distinguish implemented functionality from future work.

---

## 🔮 Future Improvements

Potential development directions include:

- Comprehensive browser-based E2E testing.
- Performance and stress testing.
- Expanded real-world scam evaluation datasets.
- Improved multilingual scam analysis.
- Additional regional fraud patterns.
- More robust voice impersonation detection.
- Expanded accessibility testing.
- Improved explainability and evidence traceability.
- Independent security assessment.
- Broader integration testing with external providers.

---

## 🤝 Contributing

Contributions, suggestions, and bug reports are welcome.

### Contribution Workflow

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Add or update relevant tests.
5. Run the verification commands.
6. Submit a pull request with a clear explanation.

Example:

```bash
git checkout -b feature/your-feature

git add .

git commit -m "feat: describe your changes"

git push origin feature/your-feature
```

Please avoid committing API keys, personal information, or sensitive user-submitted scam content.

---

## ⚖️ Disclaimer

PAUSE is an educational and preventive scam-awareness tool.

It is designed to help users identify suspicious patterns and make more informed decisions.

It does not guarantee that a message, person, website, payment request, or document is safe or fraudulent.

A low-risk assessment does not guarantee safety.

A high-risk assessment should prompt independent verification through official channels.

PAUSE does not replace professional cybersecurity investigation, bank support, law enforcement, or official fraud-reporting mechanisms.

Users should never share OTPs, UPI PINs, passwords, or banking credentials with unknown parties.

---

## 🙏 Acknowledgements

PAUSE is built using open-source technologies and Google's Gemini AI ecosystem.

Special thanks to the developers and maintainers of:

- React
- TypeScript
- Node.js
- Express
- Bun
- Vite
- Tailwind CSS
- Google GenAI SDK
- Zod
- Lucide
- Three.js

---

## 👨‍💻 Project

**PAUSE 2.0 — Your Pre-Scam Safety Shield**

Built for the challenge of preventing scams before financial or personal information loss.

**GitHub:** https://github.com/surajcmogaveera-ops/PAUSE-FRAUD-SHIELD

**Live Application:** https://pause-your-pre-scam-safety-shield.ai.studio/

### Pause. Check. Verify. Protect. 🛡️

*Because the best time to stop a scam is before it happens.*
