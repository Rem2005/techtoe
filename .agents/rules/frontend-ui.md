# Frontend UI Rules (`frontend/`)

## Stack & TypeScript Constraints

- React `19.1.1` with TypeScript `~5.8.3` (`tsconfig.app.json` enforces `strict`, `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`, `verbatimModuleSyntax`).
- Avoid TypeScript parameter properties or non-erasable syntax (`enum` where union types work, etc.) that violate `erasableSyntaxOnly`.
- Run `npm run build` and `npm run lint` in `frontend/` after edits.

## Styling & Components

- Use **Tailwind CSS v3** utility classes directly in JSX. Be aware that `frontend/src/App.css` contains legacy global element rules (`body`, `h1`, `button`) alongside `@tailwind` directives—avoid adding conflicting global element styles.
- Keep components simple and colocate state in `App.tsx` unless splitting genuinely improves clarity or reuse.
- Ensure accessibility on interactive controls: associate `<input type="file">` with a clear `<label>`, preserve keyboard focusability, provide descriptive `disabled` states, and report errors visibly.

## API Wiring & PDF Generation

- `frontend/src/App.tsx` currently hardcodes `API_BASE_URL = 'https://techtoe.onrender.com'`. When updating API config, prefer `import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'` (or explicit fallback) so local dev and Playwright verification work without editing source.
- Clean up `setInterval` timers on unmount and on file reset (preserve the `pollingInterval` ref cleanup pattern).
- When generating PDFs with `jsPDF`, wrap long `summary` and `suggestion` strings (`doc.splitTextToSize`) and track Y-offsets dynamically if modifying layout so text does not clip off the page.
- Note: `pdf-parse` is listed in `frontend/package.json` but is a Node backend dependency—do not import it in browser code.
