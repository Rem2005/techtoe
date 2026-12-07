# ChainCV (AI Resume Analyzer) — Workspace Guide

Full-stack PDF resume analyzer with two independent `npm` packages (`frontend/` and `backend/`). There is no root `package.json`.

## Tech Stack

- **Package Manager:** `npm` (separate `package-lock.json` in `frontend/` and `backend/`)
- **Frontend (`frontend/`):** React 19, TypeScript ~5.8 (`strict`, `erasableSyntaxOnly`), Vite 7, Tailwind CSS 3, Axios, jsPDF, React Icons, ESLint 9
- **Backend (`backend/`):** Node.js (CommonJS), Express 4, Mongoose 8 (MongoDB), Multer, `pdf-parse`, Orkes Conductor (`@io-orkes/conductor-javascript`), Google Gemini (`@google/generative-ai`, `gemini-1.5-flash`)

## Commands

Run commands inside each package directory:

- **Frontend (`frontend/`):**
  - `npm install` — install dependencies
  - `npm run dev` — start Vite dev server (`http://localhost:5173`)
  - `npm run build` — typecheck and bundle (`tsc -b && vite build`)
  - `npm run lint` — run ESLint (`eslint .`)
  - `npm run preview` — preview production build
- **Backend (`backend/`):**
  - `npm install` — install dependencies
  - `npm run dev` — run Express API + Orkes workers with `nodemon server.js` (`http://localhost:8080`)
  - `npm start` — run `node server.js`
- **Verification:** No unit/E2E runner is installed yet. Use `npm run build && npm run lint` in `frontend/`, `node -c` syntax checks in `backend/`, and **Playwright MCP** against the running app for UI verification.

## Directory Structure

```text
frontend/
  src/App.tsx            # Drag-and-drop upload, polling, results view, jsPDF export
  src/App.css            # Tailwind directives + legacy CSS rules
  src/main.tsx           # React StrictMode mount
backend/
  server.js              # Canonical Express + Orkes initialization & worker startup
  routes.js              # GET /, POST /upload, POST /analyze, GET /analysis/status/:resumeId
  worker.js              # Orkes TaskManager tasks: fetch_file_path_from_mongo, process_resume
  services/aiAnalyzer.js # Gemini prompt, JSON cleanup, and required-field validation
  models/Resume.js       # Resume upload metadata & status (PENDING | PROCESSING | COMPLETED | FAILED)
  models/Analysis.js     # Persisted AI analysis payload linked by resumeId
  config/db.js           # Mongoose connection via MONGO_URI
  index.js               # Legacy monolithic entry point (do not add new logic here)
```

## Coding Conventions

- Keep `backend/` in CommonJS (`require`/`module.exports`) and route new backend changes through `server.js` + `routes.js` (never diverge `backend/index.js`).
- Keep `frontend/` compliant with strict TypeScript (`noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`).
- Never log, commit, or hardcode values from `backend/.env` (`PORT`, `MONGO_URI`, `ORKES_KEY_ID`, `ORKES_KEY_SECRET`, `ORKES_SERVER_URL`, `GEMINI_API_KEY`).
- Always follow the modular rules in `.agents/rules/` (`architecture.md`, `testing-and-playwright.md`, `frontend-ui.md`, `backend-api.md`).

## Ponytail Rules — "Lazy Senior Dev" 7-Step Ladder (Always Active)

Before writing any code, climb this ladder in order and stop at the **first** rung that solves the problem:

1. **Skip if unneeded (YAGNI):** Does this feature, helper, or abstraction actually need to exist? If not, don't write it.
2. **Reuse existing code:** Reuse existing modules, schemas, components, or helpers in `frontend/` and `backend/`.
3. **Use the standard library:** Prefer Node built-ins (`fs`, `path`, `crypto`) and standard Web/JS APIs (`fetch`, `FormData`, `URL`, `Intl`) over custom wrappers.
4. **Use native platform features:** Prefer native HTML/CSS/browser capabilities (`<input type="file">`, `disabled`, Tailwind utilities) over custom state machines.
5. **Use an installed dependency:** Use packages already in `package.json` (`axios`, `jspdf`, `multer`, `mongoose`, `pdf-parse`, `react-icons`) before installing anything new.
6. **Prefer a one-liner:** Write the shortest clear expression rather than factories, wrappers, or speculative indirection.
7. **Minimum code that works:** Keep diffs minimal and reversible—while **never** compromising input validation, security, error handling, or accessibility.
