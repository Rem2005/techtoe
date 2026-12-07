---
name: orkes-workflow-dev
description: >-
  Develops, debugs, and validates Orkes Conductor workflow integration, TaskManager
  polling workers (fetch_file_path_from_mongo, process_resume), and MongoDB
  Resume/Analysis state transitions in backend/. Use when modifying async resume
  processing or workflow status handling.
---

# Orkes Conductor & Mongoose Workflow Guide

Keep `backend/routes.js`, `backend/worker.js`, and MongoDB models aligned so frontend polling (`GET /analysis/status/:resumeId`) always reaches a terminal state.

## Architecture Checkpoints

- **Workflow trigger:** `POST /analyze` in `backend/routes.js` invokes `resume_analysis_workflow_v2` (version `1`) with `{ resumeId, _createdBy }` and sets `Resume.status = 'PROCESSING'`.
- **Task 1 (`fetch_file_path_from_mongo`):** Reads `Resume` from MongoDB and outputs `{ filePath, resumeId }` (or `{ filePath: null, resumeId, error }`).
- **Task 2 (`process_resume`):** Extracts text with `pdf-parse`, calls `analyzeResumeWithAI`, writes `Analysis`, and updates `Resume.status` to `'COMPLETED'` or `'FAILED'`.

## Steps

1. **Before Editing Workers or Routes:**
   - Read `backend/routes.js`, `backend/worker.js`, `backend/models/Resume.js`, and `backend/models/Analysis.js` to verify exact field names.
   - Verify `backend/server.js` (not legacy `backend/index.js`) is the active server entry point.
2. **Preserve Terminal States:**
   - Ensure every failure path inside `process_resume` updates `Resume` with `status: 'FAILED'` and `error: err.message` so `GET /analysis/status/:resumeId` never polls `'PENDING'` forever.
   - Keep `TaskManager` concurrency/poll options explicit and clean up or handle missing `filePath` on disk safely.
3. **Verify:**
   - Run `node -c backend/server.js backend/routes.js backend/worker.js`.
   - Confirm `backend/.env` has `MONGO_URI`, `ORKES_KEY_ID`, `ORKES_KEY_SECRET`, and `ORKES_SERVER_URL` configured before starting `npm run dev` (never print secret values).
