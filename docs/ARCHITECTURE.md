# Architecture — EvidenceFusion AI

## Overview
EvidenceFusion AI is a modular, full-stack digital forensics platform. The backend and frontend are decoupled, with the backend exposing REST APIs and the frontend consuming them. The design follows forensic best practices: original evidence is never modified, all actions are audited, and AI conclusions are separated from verified findings.

## High-Level Diagram
```
+----------------+      HTTP/JSON        +------------------------------+
|  React Frontend| <-------------------->|   FastAPI Backend (Python)   |
|  (Vite + Tailwind)                    |                              |
|  - Dashboard                          |  Routers:                    |
|  - Cases                              |    auth, cases, evidence,    |
|  - Evidence                           |    anti-trace, threat-replay,|
|  - AntiTrace                          |    investigation, audit      |
|  - ThreatReplay                       |                              |
|  - EvidenceFusion (Cytoscape graph)   |  Services (forensic engines):|
|  - Investigation (Gemini summary)     |    evidence_service          |
|  - Audit log                          |    anti_trace_service          |
+----------------+                      |    threat_replay_service     |
                                       |    ai_service (Gemini)       |
                                       |                              |
                                       |  SQLAlchemy + SQLite (dev)   |
                                       +------------------------------+
                                                   |
                                                   v
                                          +---------------+
                                          | Private Storage|
                                          | (working copies)|
                                          | local / R2    |
                                          +---------------+
```

## Layers

### 1. Presentation Layer (Frontend)
- React 18 + Vite + Tailwind CSS
- React Router for client-side routing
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
- Workflow routers: `cases` (submit → review → respond → status → assign → share → `/submissions/mine` tracking view), `assignments` (Admin-only `/assignments/history` + `/assignments/transfer` — the complete assignment history and atomic access transfer), `reports`, `feedback`, `notifications` (re-filtered by current access after revocation), `users` (admin management); engines, AI summary, correlation and `/audit/` are admin-only
- CORS middleware

### 3. Service Layer (Forensic Engines)
Each engine is an independent service with well-defined functions:

- **evidence_service.py** — case CRUD, evidence ingest (working copy + SHA-256/SHA-512 + metadata), correlation (hash-match), audit logging.
- **anti_trace_service.py** — integrity re-verification (re-compute hashes vs stored), metadata anomaly detection.
- **threat_replay_service.py** — event CRUD, timeline ordering, MITRE ATT&CK technique/tactic mapping.
- **ai_service.py** — Google Gemini-backed investigation summary; clearly labeled AI-generated; gracefully degrades when `GEMINI_API_KEY` is absent.

### 4. Data Layer
- SQLAlchemy ORM + SQLite (local development)
- Models: `User`, `Case`, `Evidence`, `AuditLog`, `Event`, `Correlation`,
  `CaseAssignment`, `AssignmentEvent`, `InvestigationReport`,
  `InvestigatorFeedback`, `CaseNotification`
- The `Case` entity doubles as the submission record (`submission_ref`,
  review/response fields) — submission metadata and case metadata share one row
  so status transitions are atomic; assignment grants (case + investigator +
  assigned-by admin + timestamp + active/revoked status + permissions),
  the append-only assignment history (`AssignmentEvent`: case +
  investigator + admin + action `assigned|granted|revoked|transferred|
  modified` + timestamp + note),
  report versions,
  feedback and notifications are separate tables with foreign keys to
  `Case` / `User`
- Startup migrations (both idempotent): `migrate_legacy_roles_and_statuses`
  normalizes
  stray account roles and maps legacy case statuses to the 10-state
  lifecycle; `migrate_case_assignments` upgrades legacy `CaseAssignment`
  rows (`granted_by` → `assigned_by`, backfills `status`/`assigned_at`/
  `permissions`) and reconstructs rows for legacy `assigned_to` pointers;
  new columns are added automatically by SQLAlchemy `create_all`
- Swappable to PostgreSQL by changing `DATABASE_URL` (SQLAlchemy abstraction)

### 5. Storage Layer
- Development: local filesystem under `storage/evidence/case_<id>/`
- Final reports: private store under `storage/reports/case_<id>/` (never web-root; downloads stream through `ensure_case_access`)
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
