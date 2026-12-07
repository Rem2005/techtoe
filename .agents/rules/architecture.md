# Architecture Rules — ChainCV

## Repository Layout

- This workspace is a split-package repository (`frontend/` and `backend/`) without a root `package.json` or shared workspace manager.
- Install dependencies and run scripts separately in `frontend/` and `backend/`.
- Check `README.md` for high-level product flow; treat actual source files (`server.js`, `routes.js`, `worker.js`, `App.tsx`) as the source of truth when docs lag behind.

## End-to-End Request & Workflow Lifecycle

1. **Upload (`POST /upload`):** `routes.js` receives multipart field `resume` via Multer, saves the file under `backend/uploads/`, and creates a `Resume` document (`status: 'PENDING'`).
2. **Trigger (`POST /analyze`):** `routes.js` validates `resumeId`, starts Orkes Conductor workflow `resume_analysis_workflow_v2` (version `1`), and updates `Resume.status` to `'PROCESSING'`.
3. **Async Worker (`worker.js`):**
   - `fetch_file_path_from_mongo` resolves `filePath` from MongoDB `Resume`.
   - `process_resume` reads the PDF via `pdf-parse`, calls `analyzeResumeWithAI()` in `services/aiAnalyzer.js`, saves `Analysis`, and updates `Resume.status` to `'COMPLETED'` (or `'FAILED'` with `error` on exception).
4. **Polling (`GET /analysis/status/:resumeId`):** Frontend polls every 3s until `status` is `'COMPLETED'` (returning `data`) or `'FAILED'`.

## Architectural Guardrails

- **Canonical backend entry point:** `backend/server.js` + `backend/routes.js` is active (`npm start` / `npm run dev`). Do not duplicate edits into legacy `backend/index.js`.
- **Contract consistency:** Keep the `AnalysisData` shape (`summary`, `strengths`, `suggestion`, `overallScore`) synchronized across `services/aiAnalyzer.js`, `models/Analysis.js`, and `frontend/src/App.tsx`.
- **Minimal dependencies:** Do not introduce state libraries, ORM layers, or queues when existing Express, Mongoose, and Orkes Conductor primitives suffice.
