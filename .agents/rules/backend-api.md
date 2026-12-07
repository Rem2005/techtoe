# Backend API & Worker Rules (`backend/`)

## Express & CommonJS Conventions

- `backend/` uses Node.js CommonJS (`require` / `module.exports`) with Express 4 (`server.js` + `routes.js`).
- Keep route handlers thin: validate inputs early, return appropriate HTTP status codes (`400`, `404`, `500`), and never leak raw stack traces or `.env` secrets in responses.
- Keep `backend/.env` untouched and never log `MONGO_URI`, `ORKES_KEY_ID`, `ORKES_KEY_SECRET`, or `GEMINI_API_KEY`.

## File Uploads (`multer` + `pdf-parse`)

- Sanitize filenames and enforce PDF file type (`application/pdf` / `.pdf`) and sensible file size limits in Multer configuration when touching upload handling.
- Ensure `backend/uploads/` exists before writing and clean up or handle missing files gracefully in `worker.js`.

## MongoDB (`mongoose`) & Orkes Conductor (`worker.js`)

- Keep `Resume` (`PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`) and `Analysis` schema fields aligned with `routes.js` and `worker.js`.
- Validate `resumeId` format before Mongoose `findById` calls when touching status/analyze endpoints to return clean `400`/`404` responses rather than `500` CastErrors.
- Remember Orkes task handlers (`fetch_file_path_from_mongo`, `process_resume`) catch errors and return `{ status: 'COMPLETED', outputData: { status: 'Failure', ... } }` while marking `Resume.status = 'FAILED'` so frontend polling terminates cleanly. Preserve this behavior unless intentionally redesigning workflow failure semantics.

## Gemini Integration (`services/aiAnalyzer.js`)

- `analyzeResumeWithAI` truncates input to 15,000 chars, strips markdown fences, parses JSON, and verifies `summary`, `strengths`, `suggestion`, and `overallScore`.
- Maintain strict JSON schema validation and descriptive error propagation if adjusting prompts or upgrading from `@google/generative-ai` / `gemini-1.5-flash`.
