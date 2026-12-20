# HirePilot AI

HirePilot AI is a local-first recruitment intelligence MVP. It helps recruiters review batches of resumes against a job description, understand the evidence behind each weighted score, track review status, and draft a job advertisement with suggested posting platforms.

## Problem and project overview

Recruiters often need to compare many resumes against the same role. Manual review can make it difficult to apply criteria consistently and to explain why a candidate was surfaced. HirePilot AI extracts resume text, applies deterministic matching rules, ranks candidates, and displays supporting resume lines and missing evidence. It is a decision-support tool; it does not make hiring decisions.

The core workflow does not call an external AI service and does not require API keys.

## Features

- Batch upload of up to 25 PDF or DOCX resumes, with 5 MB per-file and 25 MB per-batch limits. Files are checked against their extension, declared type, and PDF/ZIP signature before parsing.
- PDF text extraction with `pdf-parse`; DOCX text extraction with Mammoth.
- Candidate names and titles extracted from resume text, with original filenames retained as metadata.
- Ranked skills, experience, and education results with line-referenced evidence.
- Separate evidence status for JD responsibilities and soft skills, which are displayed but not included in the weighted score.
- Review, Shortlisted, and Passed candidate statuses; exact extracted-text duplicates are skipped.
- CSV export with unrounded score and component contributions.
- Job advertisement generation and deterministic platform suggestions.
- Three fictional PDF resumes in `test-resumes/`, labeled as synthetic examples.

## Technology stack

- Frontend: React and Vite
- Backend: Node.js and Express
- Database: SQLite through `better-sqlite3`
- Resume parsing: `pdf-parse` and Mammoth
- Matching: shared JavaScript rules in `shared/matching.js`
- Tests: Node.js built-in test runner

## Architecture and data flow

```text
Recruiter browser
  ├─ Job description → browser local storage
  ├─ Resume batch → Express API → in-memory upload handling
  │                                  ├─ PDF → isolated parser process (15 s timeout)
  │                                  └─ DOCX → isolated Mammoth parser process (15 s timeout)
  │                                      ↓
  │                               duplicate/empty check
  │                                      ↓
  │                               SQLite candidate records
  └─ Candidate results ← Express API ← shared deterministic matcher
         ├─ score components and cited evidence
         ├─ unscored requirement evidence status
         └─ status updates

CSV export and job-ad generation run in the browser/API workflow.
```

The Vite development server proxies `/api` requests to Express. The Express service stores extracted resume text, original filename, review status, and creation time in `data/hirepilot.db`. Uploaded document bytes are held in memory while parsing; the application does not retain the original upload file. The job description is saved in the browser's local storage.

## Installation and local startup

Requirements: Node.js 20 or newer and npm.

Before starting the API, configure a recruiter token of at least 32 characters. An optional viewer token grants read-only candidate access. Generate independent secrets with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`; keep them in environment variables and provide them to recruiters out of band. Do not put tokens in source files or Vite build variables. For cross-origin development, set `FRONTEND_ORIGIN` to the exact dashboard origin (normally `http://localhost:5173`). If it is unset, cross-origin browser access is not allowed.

```bash
npm install
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The API listens on port 3001 by default. Set `PORT` to use a different API port.

The dashboard asks for the access token after loading. Recruiter tokens allow candidate listing, resume uploads, and status changes; viewer tokens allow candidate listing only. The token stays in browser memory and is cleared on reload. The health endpoint is public. Job-ad generation requires a valid viewer or recruiter token; it does not read or modify candidate records.

To build and serve the production frontend locally:

```bash
npm run build
npm start
```

Run `npm start` from the project directory so Express can find the generated `dist/` directory and the local `data/` folder.

## Load and test the synthetic resumes

The files in `test-resumes/` are fictional examples, not preloaded candidates:

- `synthetic-ananya-rao.pdf` — Ananya Rao, Frontend Developer
- `synthetic-priya-sharma.pdf` — Priya Sharma, Senior Product Engineer
- `synthetic-rahul-mehta.pdf` — Rahul Mehta, Full Stack Engineer

1. Start HirePilot AI using `npm run dev`.
2. In the dashboard, use the resume upload control to select all three PDFs from `test-resumes/`.
3. Analyze the batch against the default Senior Product Engineer JD, or paste another JD and select **Analyze against JD**.
4. Expand each candidate's match details to review the score components, evidence, missing evidence, and unscored JD requirements.
5. Try the Review, Shortlisted, and Passed actions, then use **Export CSV**.

The PDFs are synthetic and visibly labeled for testing. Re-uploading identical extracted resume text is skipped. Uploaded candidates and review statuses are stored in the local SQLite database; the browser-only sample profiles added with **Add sample profiles** are not persisted there.

## Matching methodology and scoring

Matching is deterministic and rule-based; it is not generated by an external AI model. The matcher extracts a curated set of technical requirements, an explicit minimum experience duration, and degree/field requirements from the JD. Stop words and generic role language are excluded from technical skill matching. Recognized synonyms and related technologies are distinguished and their evidence is shown.

Default weighted components:

| Component | Weight | Method |
|---|---:|---|
| Skills | 60% | Average of recognized JD technical requirements. Exact or normalized equivalent terms receive full component credit; catalogued related technologies receive 0.5 credit; requirements without resume evidence receive 0. |
| Experience | 25% | Uses explicit resume duration statements against the JD minimum, capped at full credit when the minimum is met. Conflicting explicit duration statements are flagged for human review and scored using the lowest stated duration pending review. |
| Education | 15% | Checks explicit degree level and field evidence. Related degree-level evidence receives partial credit with the missing field labeled “Not evidenced in resume.” An equivalent-experience alternative requires the stated experience minimum and relevant technical evidence in work or project content; years alone are insufficient. |

Only criteria the deterministic parser recognizes are included in the normalized weighted result; a component with no applicable criterion receives no baseline credit. A blank resume, blank job description, zero configured weight across recognized criteria, or unsupported-only JD produces **Not scored**, not a default score. When a JD mixes supported and unsupported requirements, the result is marked partial and the unrecognised requirements are listed separately as not scored. Recognized skills absent from a resume are listed as missing; requirements the parser cannot map to its catalog are not mislabeled as candidate gaps. Every awarded skill, experience, or education point requires citeable resume evidence. Explicit year durations accept numeric and common written-number forms through ninety-nine; ambiguous/conflicting duration statements still need human review. Scores remain deterministic text matching, not semantic AI analysis. The weighted result is rounded to a whole percent for display. Unrounded component percentages and weighted contributions are also displayed and included in CSV output. Responsibilities and soft skills are presented separately with evidence statuses; they are not part of the 60/25/15 score. Missing evidence is not proof that a candidate lacks a qualification.

## Tests and verified results

Run the full automated test suite and production build:

```bash
npm test
npm run build
```

Latest verified local results (2026-12-20): **43 tests passed, 0 failed**; the Vite production build completed successfully and transformed 31 modules. The suite includes the synthetic PDF workflow, scoring/evidence rules, repository/migration behavior, API authentication and authorization, CORS, safe errors, duplicate ingestion, and CSV behavior. The PostgreSQL integration test also passed against the isolated local `hirepilot_ai_test` database. GitHub Actions runs the general test suite and production build; the PostgreSQL integration test is skipped there unless a dedicated test database is configured.

## Database compatibility

SQLite remains the default local database at `data/hirepilot.db`. To use PostgreSQL, install the declared `pg` runtime dependency, set `DATABASE_URL`, then start the server; PostgreSQL schema migrations run at startup and are recorded in `schema_migrations`. Set `PGSSL=true` only when the PostgreSQL endpoint requires TLS with certificate verification.

PostgreSQL data is never populated from SQLite automatically. To explicitly import the local database, first ensure the PostgreSQL schema has been migrated by starting the app once with `DATABASE_URL`, then run `npm run db:import-sqlite`. Set `SQLITE_IMPORT_PATH` to choose a different source file. The import opens SQLite read-only and inserts by content hash, skipping duplicates.

## AI-assisted development disclosure

AI-assisted coding tools were used during development. The core resume matching and job-ad workflow use local deterministic code and do not require an external AI model or API key. Test results document the checks run; recruiters should still review resumes and cited evidence themselves.

## Privacy, security, and deployment limitations

- Resume text can contain personal information. Extracted text, filenames, review status, and timestamps are stored in the local SQLite database. The database and its backups are excluded by `.gitignore`; do not publish them.
- The synthetic PDFs contain fictional candidate and contact details and are explicitly labeled as test material.
- The job description is stored in browser local storage.
- Candidate list, upload, and status routes require the environment-configured Bearer token. The delete-all API route is removed. CORS allows only the exact `FRONTEND_ORIGIN`; this is a browser policy, not authentication.
- The application does not provide encryption at rest. Local development uses HTTP unless deployed behind HTTPS; resume transport is encrypted only when HTTPS is enforced by the deployment.
- Upload validation checks file extensions, declared MIME consistency, PDF or ZIP signatures, parser readability, per-file and batch size limits, and individual parse timeouts. At most two parser processes run at once; failed files are reported by filename while successful files can still be ingested. These checks do not include malware scanning or guarantee that a document is safe.
- There is no OCR for scanned/image-only PDFs. Extraction and matching are lexical and may miss relevant evidence or synonyms.

Do not expose this MVP publicly as a live recruitment service without reviewing token distribution and rotation, HTTPS enforcement, upload controls, data retention procedures, and deployment-specific monitoring. Treat scores as decision support, not automated hiring decisions.
