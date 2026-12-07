---
name: code-review
description: >-
  Audits git diffs or modified workspace files for bugs, edge cases, TypeScript
  strictness, security vulnerabilities, over-engineering, and ChainCV project
  conventions. Use before merging, committing, or finalizing a feature or refactor.
---

# Code Review

Review changes like a pragmatic senior engineer focused on correctness, security, and minimal complexity.

## Steps

1. **Collect Changes:**
   - If inside a Git repo, inspect `git status` and `git diff` (staged and unstaged).
   - If `.git` is not initialized, inspect the modified files in `frontend/src/` and `backend/` directly.
2. **Audit Against Checklist:**
   - **Correctness & Edge Cases:** Null/empty PDFs, invalid Mongo ObjectIds, uncleaned polling `setInterval`, unhandled Promise rejections, or broken `AnalysisData` contract between `aiAnalyzer.js`, `Analysis.js`, and `App.tsx`.
   - **Security:** Multer upload validation (file type/size/filename sanitization), CORS exposure, leaked secrets from `backend/.env`, or raw error stack traces in HTTP responses.
   - **TypeScript & Lint:** `erasableSyntaxOnly`, `noUnusedLocals`, `noUnusedParameters`, ESLint React hooks rules.
   - **Architecture Drift:** Verify backend changes target `backend/server.js` + `backend/routes.js`, not legacy `backend/index.js`.
   - **Ponytail Simplicity:** Flag dead abstractions, reinvented stdlib/browser features, and avoidable dependencies.
3. **Verify Checks:**
   - Run `npm run build` and `npm run lint` in `frontend/`, and `node -c` on changed `backend/` JS files.
4. **Report Findings:**
   - Group by severity (**Critical**, **Warning**, **Suggestion**) with exact file paths, line numbers, and concrete fixes.
