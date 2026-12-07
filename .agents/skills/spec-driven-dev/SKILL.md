---
name: spec-driven-dev
description: >-
  Drafts and verifies a lean technical specification before implementing complex or
  cross-cutting features across frontend/, backend/, MongoDB schemas, or Orkes
  workflows. Use when adding multi-file features, changing API contracts, or
  modifying async processing pipelines.
---

# Spec-Driven Development

Write the smallest technical spec needed to align frontend, backend, database, and workflow contracts before editing code.

## When to Use

- Changes touching both `frontend/` and `backend/` (e.g., new endpoints, `AnalysisData` schema changes, auth, or upload limits).
- Changes to Orkes Conductor task inputs/outputs (`backend/worker.js`) or Mongoose models.

## Procedure

1. **Scope & Ponytail Check:**
   - State the user goal in 1–2 sentences.
   - Check the 7-step Ponytail ladder in `AGENTS.md`: list what can be reused or skipped.
2. **Contract & Data Flow:**
   - Document affected routes (`backend/routes.js`), Mongoose fields (`Resume`, `Analysis`), Orkes task payloads (`worker.js`), and frontend types (`AnalysisData` in `frontend/src/App.tsx`).
   - Call out environment variables or external dependencies (MongoDB, Orkes, Gemini).
3. **Edge Cases & Security:**
   - Cover invalid file types/sizes, missing `resumeId` / invalid ObjectIds, polling timeouts, and Gemini JSON parse failures.
4. **Verification Plan:**
   - Specify exact checks: `frontend/` (`npm run build`, `npm run lint`, Playwright MCP browser check) and `backend/` (`node -c`, endpoint smoke check).
5. **Confirm & Implement:**
   - Present the lean spec (keep under ~50 lines) and confirm any ambiguous trade-offs with the user before writing code.
