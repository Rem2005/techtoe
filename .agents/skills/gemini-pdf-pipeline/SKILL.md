---
name: gemini-pdf-pipeline
description: >-
  Modifies and validates the PDF-to-AI-to-PDF pipeline: backend pdf-parse text
  extraction, Gemini structured JSON analysis in backend/services/aiAnalyzer.js,
  and client-side jsPDF report export in frontend/src/App.tsx. Use when tuning
  prompts, changing AnalysisData fields, or fixing PDF extraction/export bugs.
---

# Gemini & PDF Pipeline

Maintain end-to-end schema integrity from uploaded PDF text extraction through Gemini JSON output to client-side `jsPDF` rendering.

## Pipeline Contract (`AnalysisData`)

Every stage shares these exact keys:
- `summary` (`string`)
- `strengths` (`string[]`)
- `suggestion` (`string`)
- `overallScore` (`number`)

## Steps

1. **PDF Extraction (`backend/worker.js`):**
   - Verify `pdf-parse` extracts non-empty trimmed text before calling `analyzeResumeWithAI(text)`.
   - Keep `aiAnalyzer.js` input truncation (`15000` chars) intentional and safe against oversized payloads.
2. **Gemini Prompt & JSON Validation (`backend/services/aiAnalyzer.js`):**
   - Keep strict JSON-only output instructions and defensive markdown-fence stripping / required-field checks (`summary`, `strengths`, `suggestion`, `overallScore`).
   - Validate field types (`Array.isArray(strengths)`, finite `overallScore`) before persisting to `Analysis` in MongoDB.
   - Use **Context7 MCP** or the installed **Gemini API** plugin docs if upgrading `@google/generative-ai` or changing model/structured-output APIs.
3. **Client PDF Export (`frontend/src/App.tsx`):**
   - Check text wrapping (`splitTextToSize`) and vertical page spacing in `downloadPDF()` whenever `AnalysisData` fields change so long summaries/suggestions do not clip.
4. **Verify:**
   - `node -c backend/services/aiAnalyzer.js backend/worker.js`
   - `cd frontend; npm run build; npm run lint`
   - Test PDF download and UI rendering with **Playwright MCP**.
