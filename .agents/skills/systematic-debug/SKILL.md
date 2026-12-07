---
name: systematic-debug
description: >-
  Guides a structured reproduce -> hypothesize -> isolate -> fix -> verify
  debugging loop across the React frontend, Express API, MongoDB models, Orkes
  Conductor worker, and Gemini AI analyzer. Use when diagnosing bugs, failed
  uploads, stuck PENDING polling, or runtime errors.
---

# Systematic Debugging

Never guess blindly—isolate the failing layer in the ChainCV pipeline before editing code.

## Pipeline Layers

1. **Frontend (`frontend/src/App.tsx`):** File validation, `API_BASE_URL` target, `FormData` upload (`resume`), 3s polling interval, `jsPDF` rendering.
2. **Express API (`backend/server.js`, `backend/routes.js`):** Multer disk write to `backend/uploads/`, `Resume` insert, Orkes `startWorkflow('resume_analysis_workflow_v2')`, status lookup.
3. **Orkes Worker (`backend/worker.js`):** `fetch_file_path_from_mongo` and `process_resume` polling via `TaskManager`.
4. **PDF + AI (`backend/services/aiAnalyzer.js`):** `pdf-parse` text extraction and Gemini `generateContent` JSON parsing.

## Steps

1. **Reproduce:** Capture the exact error message, HTTP status, browser console/network log (via **Playwright MCP** for UI issues), or backend terminal log.
2. **Hypothesize:** Name the single most likely failing boundary (e.g., CORS/API URL mismatch, missing `backend/.env` var, `CastError` on `resumeId`, Orkes worker not polling, or Gemini returning non-JSON).
3. **Isolate:** Inspect only the relevant file/log or run a minimal targeted check (e.g., `GET /`, `GET /analysis/status/:resumeId`, or `npm run build`).
4. **Fix Minimally:** Apply the smallest root-cause fix—avoid masking errors with silent catches.
5. **Verify End-to-End:** Re-run the reproduction case, run `npm run build && npm run lint` in `frontend/` (or `node -c` in `backend/`), and confirm the error no longer occurs.
