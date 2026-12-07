---
name: tdd-workflow
description: >-
  Enforces a Red-Green-Refactor cycle using unit tests (or lightweight Node/Vitest
  checks) for business logic and Playwright MCP or Playwright E2E tests for
  critical user flows. Use when implementing new features, bug fixes, or refactors
  where behavior must be proven before and after changes.
---

# TDD Workflow

Follow Red -> Green -> Refactor without adding unnecessary test harness bloat.

## Steps

1. **Red — Write or Define the Failing Check:**
   - **Backend logic** (`aiAnalyzer.js` JSON parsing, Multer filters, route validation): write a focused unit test (using `node --test` built into Node or Vitest if installed) that fails on current code.
   - **Frontend / UI flows** (`App.tsx` upload, progress bar, polling, error display, PDF export): define the failing assertion or Playwright scenario (intercepting `/upload`, `/analyze`, `/analysis/status/:resumeId` so tests are deterministic).
2. **Green — Minimum Implementation:**
   - Write the minimum code that passes the failing test, following the Ponytail 7-step ladder in `AGENTS.md`.
   - Re-run the test / Playwright MCP check and confirm it passes.
3. **Refactor — Clean Up:**
   - Remove duplication, check strict TypeScript types, and verify no unused imports/variables remain.
4. **Verify Full Baseline:**
   - In `frontend/`: `npm run build` and `npm run lint`.
   - In `backend/`: `node -c server.js routes.js worker.js services/aiAnalyzer.js`.
   - For UI changes: inspect the running app at `http://localhost:5173` with **Playwright MCP** and confirm zero console/page errors.
