# PAUSE Testing and Reliability Report

**Review date:** 2026-12-05
**Test runner:** Node.js `node:test` through TSX 4.23.15
**Package manager:** Bun 1.4.5 with the committed `bun.lock`

## Executive summary

The existing 32 tests were retained. The suite now has **55 passing tests** across deterministic units, API integration, SSR component contracts, and backend user-flow journeys. c8 produces statement, branch, function, and line coverage plus `coverage/lcov.info`. A GitHub Actions workflow installs from the frozen Bun lock and runs type checking, tests, coverage, and the production build.

This provides integration coverage and service-level user journeys across selected backend workflows. It does not provide browser-driven end-to-end testing or direct DOM interaction coverage; those gaps are called out below.

## Test inventory

| Area | Existing and added coverage | Gaps |
|---|---|---|
| Unit | Deterministic rules and URL inspection, confidence preservation, shared Zod schemas, UPI parsing, conversation timeline and escalation, decision score mapping, document-output parsing, QR classification/decoding fallback, multimodal evidence correlation, graph construction, verification plans, and benchmark metric calculations. | Some rare rule branches and malformed binary/image decoder paths remain uncovered. |
| Integration/API | Real Express app on ephemeral localhost ports. Health, text analysis, multimodal analysis, conversation analysis, UPI analysis, document routes, search/decision/advisor validation and missing-key responses, benchmark metadata and NDJSON run, JSON parser errors, size limit, and rate limiting are covered. | Search, advisor, and document provider-success behavior is not exercised against live Google services; tests avoid production keys. |
| Component | React server-rendered markup checks for navigation groups, workspaces, result states, accessibility labels, and static responsive/accessibility contracts. | No DOM renderer or browser interaction harness. Loading, form submission, reset, and drawer open/close behavior are not driven through actual UI events. |
| Backend user journeys | Text submission → deterministic evidence → guided verification; conversation escalation; UPI PIN request → independent safety steps; QR payment payload → multimodal result; benchmark stream → final summary. | These are service-level journeys, not browser journeys. Document coverage verifies malformed upload and missing-key behavior, plus successful result parsing as a unit. |
| Security/regression | Prompt-injection handling, no-fetch URL/QR behavior, image signature checks, unsafe QR schemes, malformed and oversized JSON, API error envelopes, missing API key, rate limiting, benign false-alarm resistance, original API contracts, sample scenarios, and grouped workspace aliases. | No fuzzing, penetration test, browser security audit, or live service abuse test. |
| Accessibility | Static semantic/ARIA/keyboard-label assertions and SSR checks for all existing navigation groups. | No axe scan or interactive keyboard/screen-reader testing. |
| Performance | None. | No load, latency, bundle budget, or concurrency benchmark is configured. |

The original tests are in `tests/pause.test.ts`, `tests/pause2.test.ts`, and `tests/pause3.test.ts`. The new cases are in `tests/pause4.test.ts`. No existing tests were deleted or weakened.

## Tests added and bugs fixed

- Added 23 tests covering schemas, normal versus suspicious URL and message inputs, low-confidence behavior, UPI parsing, neutral and escalating conversations, decision provider mapping and incomplete responses, document response parsing, QR schemes and sanitization, multimodal conflict correlation, health/dataset routes, invalid API bodies, text-to-verification flow, conversation and UPI journeys, QR-to-risk flow, document signature/error behavior, benchmark NDJSON, parser size/malformed JSON, graph relationships, and sidebar workspace aliases.
- Added a small decision AI client interface so decision-scoring logic can be exercised with a realistic provider response without a production key.
- Extracted document response parsing into a pure function used by the analyzer, making schema validation and malformed model output independently testable.
- Corrected the document route to return `400` for an invalid file signature instead of mapping a client upload error to an upstream `502` response.
- Normalized Express JSON parser failures into the existing `{ error }` JSON response shape and stopped returning the default HTML/stack error page for malformed or oversized bodies.
- Corrected URL nesting analysis so the conventional `www.` prefix does not create a false positive for `https://www.rbi.org.in`.
- The first expanded test run exposed the `www` false positive (50/51 passed). The rule was corrected, the Express parser error path was hardened, and the final suite passed without skipping or deleting tests.

## Coverage before and after

Both measurements use c8 with the same all-source include set: `server.ts` and `src/**/*.ts(x)`. The baseline ran the original 32 test files; the expanded run includes all 55 tests.

| Metric | Original 32 tests | Expanded 55 tests | Change |
|---|---:|---:|---:|
| Statements | 54.26% (6,981 / 12,864) | 56.52% (7,272 / 12,864) | +2.26 pp |
| Branches | 63.64% (443 / 696) | 68.69% (564 / 821) | +5.05 pp |
| Functions | 57.81% (111 / 192) | 60.62% (117 / 193) | +2.81 pp |
| Lines | 54.26% (6,981 / 12,864) | 56.52% (7,272 / 12,864) | +2.26 pp |

The all-source denominator includes UI and runtime paths that SSR/API tests do not exercise. This is why whole-project coverage is lower than a loaded-modules-only report. No arbitrary global coverage threshold was added. The report highlights where browser and provider-success tests would have the greatest value.

## Commands and actual results

| Command | Result |
|---|---|
| `bun install --frozen-lockfile` | Passed. Final check verified 245 direct installs across 329 packages with no lockfile changes. |
| `bun run lint` | Passed; executes `tsc --noEmit`. |
| `bun run test` | Passed: 55 tests, 0 failed, 0 skipped. |
| `bun run test:coverage` | Passed: same 55 tests; 56.52% statements/lines, 68.69% branches, 60.62% functions. Wrote `coverage/lcov.info`. |
| `bun run build` | Passed; Vite transformed 2,189 modules. |
| `bun audit` | Passed: no vulnerabilities found across 324 packages. |
| `git diff --check` | Passed. |

The API tests bind temporary localhost servers and were run with permission to open those connections. Tests use injected deterministic AI responses or exercise explicit missing-key behavior; no production Gemini key is needed.

The build still reports two non-failing warnings: Vite’s upcoming native config loader does not support the current `__dirname` use, and the 3D topology chunk is 620.68 kB. They are unrelated to test execution and remain follow-up work.

## Dependency and coverage configuration

- Added `c8@12.0.0` as a development dependency because it emits the requested statement, branch, function, and line metrics and an lcov artifact from the existing Node test runner.
- c8’s dependency tree initially included four moderate advisories through `test-exclude` → `glob` / `minimatch`. Since `test-exclude`’s declared ranges prevented an in-range security fix, the root manifest pins patched `glob@14.0.6` and `minimatch@11.0.10` with overrides. c8’s full coverage suite passed with these overrides, the frozen install remained consistent, and `bun audit` then reported no vulnerabilities.
- `npm run test:coverage` initially worked, but the exact Bun CI invocation exposed Bun shell expansion of c8 include globs. Coverage globs are now stored in the c8 section of `package.json`; both npm and Bun coverage commands now pass with the same metrics.
- `.github/workflows/ci.yml` installs the locked Bun dependencies, runs TypeScript validation, unit/integration tests, coverage, uploads `coverage/lcov.info`, and builds the production client. It passes no production secrets to ordinary tests.

The GitHub-hosted workflow has been added but cannot be reported as executed on GitHub from this workspace. Its individual commands were run locally using Bun 1.4.5.

## Regression evidence

- All original 32 named tests still run and pass as part of the 55-test suite.
- Test 16 continues to verify all eight supported channels and seven sample scenarios.
- Existing SSR checks continue to cover the grouped sidebar; the new alias test verifies message, graph, and verification sub-workspaces map back to the correct primary navigation entry.
- Tests exercise the original API success shapes, error envelope, health and dataset responses, multimodal/conversation/UPI results, benchmark NDJSON format, and explicit missing-key responses.
- `src/server/safetyEngine.ts` deterministic protections remain active and are covered by benign/suspicious regression cases; the only behavior change is excluding the ordinary `www.` prefix from nested-host false positives.

## Remaining untested areas

- Full browser E2E journeys and direct UI events (form interactions, loading/error transitions, reset, mobile drawer, focus movement) need a browser test runner and installed browser. No browser E2E coverage is claimed here.
- Live Google model provider calls are intentionally not run. Search, advisor, document, and decision routes are validated with no-key/error coverage; decision mapping and document result parsing are tested with controlled provider-shaped values.
- QR decoding tests exercise payload classification and client-decoded payload fallback. A real QR pixel fixture proving local server-side detection is still needed.
- Live voice, three-dimensional canvas interaction, high-volume throughput, latency under load, and concurrent benchmark cancellation are not covered.
- Whole-source coverage is 56.52% for statements/lines. The larger uncovered areas include 3D graphics, live voice, and stateful React workspaces that require browser-level testing.

## Reproduction

```bash
bun install --frozen-lockfile
bun run lint
bun run test
bun run test:coverage
bun run build
```
