# Architecture — EvidenceFusion AI

## Overview
EvidenceFusion AI is a modular, full-stack digital forensics platform. The backend and frontend are decoupled, with the backend exposing REST APIs and the frontend consuming them. The design follows forensic best practices: original evidence is never modified, all actions are audited, and AI conclusions are separated from verified findings.

## High-Level Diagram
```
 React Frontend (Vite + Tailwind + React Router)
   ├─ Dashboard          8 role-scoped counters (/dashboard/stats)
   ├─ Cases              professional table + /cases/:id detail (5 tabs)
   ├─ Evidence           ingest, viewer, correlation graph
   ├─ AntiTrace          integrity re-verification
   ├─ ThreatReplay       timeline + MITRE ATT&CK mapping
   ├─ Investigation      Gemini AI summary (labelled)
   ├─ Reports            /reports/:id 15-section preview + PDF download
   └─ Audit log          chain of custody
          │  HTTP/JSON  (JWT Bearer, axios interceptor)
          ▼
 FastAPI Backend (Python)
   ├─ Routers:    auth, cases, evidence, anti-trace, threat-replay,
   │              investigation, audit, analyses, dashboard, reports,
   │              feedback, assignments, notifications, users
   ├─ Services:   evidence_service, anti_trace_service,
   │              threat_replay_service, ai_service (Gemini),
   │              module_runner  — persists AnalysisRun + per-item results,
   │              report_builder — 15 sections from saved rows only,
   │              report_pdf     — reportlab PDF renderer
   └─ Data:       SQLAlchemy + SQLite (dev) / PostgreSQL-ready
          │
          ▼
 Private storage (never web-root)
   ├─ working copies: storage/evidence/case_<id>/   (originals untouched)
   └─ report PDFs:    storage/reports/case_<id>/    (prod: Cloudflare R2)
```

## Layers

### 1. Presentation Layer (Frontend)
- React 18 + Vite + Tailwind CSS
- React Router for client-side routing — including real routes `/cases/:id`
  (case detail: Overview / Evidence / Analysis / Reports / Activity tabs)
  and `/reports/:id` (15-section preview, workflow action buttons for the
  Administrator, PDF download), both reachable by direct URL/refresh
- Axios for API calls (JWT attached via interceptor)
- Lucide React icons
- Cytoscape.js for evidence relationship graphs
- Plotly.js for timeline charts
- Single build artifact served by the backend (SPA fallback)

### 2. API Layer (Backend)
- FastAPI with automatic OpenAPI docs at `/docs`
- Pydantic v2 schemas for request/validation
- JWT (HS256) stateless authentication
- Role-Based Access Control (RBAC): `admin`, `investigator`
- Per-case authorization: `ensure_case_access()` / `can_access_case()` in `deps.py` — **assignment-only**: an investigator passes only with an active `CaseAssignment` for that exact user and case (admin always passes; owner auto-access removed), re-checked on every case/evidence/report/feedback/notification API and file download; 403 is generic, 404 for missing ids (IDOR-proof)
- Workflow routers: `cases` (submit → review → respond → status → assign → share → `/submissions/mine` tracking view + `/cases/{id}/detail` aggregate), `assignments` (Admin-only `/assignments/history` + `/assignments/transfer` — the complete assignment history and atomic access transfer), `analyses` (persisted module runs: execute admin-only, read on case access), `dashboard` (`/dashboard/stats` — 8 role-scoped counters), `reports` (upload + 15-section generation + the draft → submit-for-approval → approve/reject → release state machine), `feedback`, `notifications` (re-filtered by current access after revocation), `users` (admin management); engines, AI summary, correlation and `/audit/` are admin-only
- CORS middleware

### 3. Service Layer (Forensic Engines)
Each engine is an independent service with well-defined functions:

- **evidence_service.py** — case CRUD, evidence ingest (working copy + SHA-256/SHA-512 + metadata), correlation (hash-match), audit logging, case-detail aggregates (`report_status` / `analysis_status`).
- **anti_trace_service.py** — integrity re-verification (re-compute hashes vs stored), metadata anomaly detection.
- **threat_replay_service.py** — event CRUD, timeline ordering, MITRE ATT&CK technique/tactic mapping.
- **module_runner.py** — executes a forensic module for a case and **persists** the run (`AnalysisRun`: module, `executed|failed|not_applicable`, summary, stats, error, executor, timestamps) plus per-item `AnalysisResult` rows — the only input the report generator trusts for module output.
- **report_builder.py** — builds the **15-section** report content (fixed order) strictly from saved rows (case record, evidence hashes, persisted runs/results, assignment history, audit, workflow timestamps); missing inputs become "Not Executed" / "Not Available" / "Not Applicable"; the AI summary (section 12) runs behind a 20-second timeout and degrades to "Not Available"; AI text is explicitly labelled unverified.
- **report_pdf.py** — reportlab renderer that turns the same section block list (`kv|p|ul|table|note`) the web preview renders into the court-ready PDF (`{token}_Forensic_Report_v{n}.pdf`, sha256/sha512 recorded).
- **ai_service.py** — Google Gemini-backed investigation summary; clearly labeled AI-generated; gracefully degrades when `GEMINI_API_KEY` is absent.

### 4. Data Layer
- SQLAlchemy ORM + SQLite (local development)
- Models: `User`, `Case`, `Evidence`, `AuditLog`, `Event`, `Correlation`,
  `CaseAssignment`, `AssignmentEvent`, `AnalysisRun`, `AnalysisResult`,
  `InvestigationReport`, `InvestigatorFeedback`, `CaseNotification`
- The `Case` entity doubles as the submission record (`submission_ref`,
  review/response fields) — submission metadata and case metadata share one row
  so status transitions are atomic; assignment grants (case + investigator +
  assigned-by admin + timestamp + active/revoked status + permissions),
  the append-only assignment history (`AssignmentEvent`: case +
  investigator + admin + action `assigned|granted|revoked|transferred|
  modified` + timestamp + note),
  report versions (`InvestigationReport` unified for uploaded and
  generated reports: `kind` `upload|generated`, workflow `status`
  `draft|pending_approval|approved|released|rejected`, `sections_json`
  ordered block list, approval/release timestamps, PDF sha256/sha512,
  version + regeneration counter),
  feedback and notifications are separate tables with foreign keys to
  `Case` / `User`
- Startup migrations (idempotent): `migrate_legacy_roles_and_statuses`
  normalizes
  stray account roles and maps legacy case statuses to the 10-state
  lifecycle; `migrate_case_assignments` upgrades legacy `CaseAssignment`
  rows (`granted_by` → `assigned_by`, backfills `status`/`assigned_at`/
  `permissions`) and reconstructs rows for legacy `assigned_to` pointers;
  legacy report rows are backfilled to `kind='upload'`,
  `status='released'` so previously uploaded reports keep their
  visibility; new columns are added automatically by SQLAlchemy
  `create_all`
- Swappable to PostgreSQL by changing `DATABASE_URL` (SQLAlchemy abstraction)

### 5. Storage Layer
- Development: local filesystem under `storage/evidence/case_<id>/`
- Final reports: private store under `storage/reports/case_<id>/` —
  uploaded originals and the generated `{token}_Forensic_Report_v{n}.pdf`
  (never web-root; downloads stream through `ensure_case_access` +
  release-status checks)
- Originals and outputs stay separate: evidence originals are never
  rewritten; generated PDFs, processed copies and analysis outputs live
  apart from them
- Production: Cloudflare R2 (abstracted behind `STORAGE_BACKEND` setting)
- Original evidence never modified; analyzed copies stored privately

## Security Boundaries
- `GEMINI_API_KEY`, `R2_*`, `SECRET_KEY` live only in backend `.env` — never in frontend, never committed.
- Passwords hashed with bcrypt.
- File uploads validated by extension; stored outside web root where possible.
- No execution of uploaded binaries.

## Deployment Context
Local: backend (`uvicorn :8000`) + frontend (`vite :5173`) or single-origin (`:8000` serving built frontend).
Production plan: Cloudflare Pages (frontend) + Cloudflare Workers/R2 (storage) + a compatible Python backend environment for native forensic processing (see `docs/DEPLOYMENT.md`).
