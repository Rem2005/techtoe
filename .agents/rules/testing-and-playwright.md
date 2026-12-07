# Testing & Playwright Verification Rules

## Current Test Baseline

- Neither `frontend/` nor `backend/` currently has a unit test runner or Playwright test package installed.
- Before reporting any change as verified, run:
  - Frontend: `npm run build` (`tsc -b && vite build`) and `npm run lint` (`eslint .`) inside `frontend/`.
  - Backend: syntax verification (`node -c <file>`) on modified CommonJS files and smoke checks against `GET /` when running locally.

## UI Verification with Playwright MCP

- Whenever you modify UI code in `frontend/`, verify the rendered application in a real browser using the **Playwright MCP** server (`@playwright/mcp`).
- Start the Vite dev server (`cd frontend; npm run dev` on `http://localhost:5173`) and confirm:
  1. Initial page renders without console errors or uncaught page errors.
  2. Layout, drag-and-drop upload zone, disabled button states, and error/progress states behave as intended at desktop and mobile viewports.
  3. Core user flows (file selection, upload/analyze states, completed results rendering, and PDF download trigger) are exercised end-to-end.

## Writing Playwright E2E Tests (When Test Suite Is Added)

- Write minimal, high-value tests covering critical user journeys (`upload -> poll -> render analysis -> download PDF` and error/failed-analysis states).
- **No page-object bloat:** Keep tests flat and readable in `*.spec.ts`; use user-facing locators (`getByRole`, `getByLabel`, `getByText`) directly instead of Page Object Model wrapper classes or fragile CSS/XPath selectors.
- **Deterministic network isolation:** Intercept `POST /upload`, `POST /analyze`, and `GET /analysis/status/:resumeId` via `page.route()` for CI/local UI tests so tests never depend on live Render, Orkes Conductor, MongoDB, or Gemini quota.
- Keep unit tests (when adding Vitest) focused on pure logic: `aiAnalyzer.js` JSON sanitization/validation, Multer/route validation, and frontend state/PDF helper functions.
