# 🔬 EvidenceFusion AI — Digital Forensics & Cyberattack Investigation Platform

> **From Raw Evidence to Courtroom-Ready Truth.**

**EvidenceFusion AI** is an intelligent digital forensics and cyberattack investigation platform that turns raw evidence into verified, court-ready findings.

Instead of juggling separate tools for integrity verification, correlation and incident reconstruction, a forensic investigator can ingest evidence once and drive three integrated engines from a single workspace — with every action recorded in an immutable chain-of-custody log.

Every conclusion is either **cryptographically verified** (SHA-256/SHA-512, metadata, custody logs) or **clearly labelled as AI-assisted** — never presented as verified forensic fact.

---

## 📌 1. Problem Statement

Forensic investigations produce large volumes of heterogeneous material — documents, images, logs, disk images and reports — that must be preserved, verified, correlated and reconstructed under strict evidentiary rules.

In practice, integrity hashing, metadata review, relationship mapping and timeline reconstruction live in separate tools with separate logs. Findings are hard to reproduce, provenance is easy to lose, and AI-generated commentary risks being mistaken for verified evidence.

EvidenceFusion AI addresses this by combining ingestion, verification, correlation and reconstruction in one auditable platform where **originals are never modified**, every action is logged, and AI output is always separated from verified findings.

## 🎯 2. Project Objectives

- Ingest evidence as read-only working copies without ever modifying the original.
- Compute strong hashes (SHA-256 / SHA-512) at ingest and re-verify them on demand.
- Extract structured case-study content: 13 required sections, findings, evidence items.
- Identify entities and correlate them into a relationship graph.
- Reconstruct incident timelines and map attack patterns to MITRE ATTACK.
- Generate AI-assisted investigation summaries, clearly separated from verified findings.
- Record every action in a chain-of-custody audit log with user, timestamp and resource.
- Enforce authentication and role-based access control (administrator / investigator).
- Deliver a responsive, accessible, themeable UI with loading, empty and error states everywhere.

## ✨ 3. Features

| Feature | Description |
| ----------------------------- | ------------------------------------------------------------ |
| Evidence Ingestion | Upload working copies; originals are never modified. |
| Cryptographic Integrity | SHA-256 / SHA-512 computed at ingest, re-verifiable anytime (AntiTrace). |
| Metadata Anomaly Detection | Filesystem-level metadata inspection — binaries are never executed. |
| Case Study Parsing | 10 forensic case studies (FC-2026-001…010), 13 sections each, with findings and graphs. |
| Document Viewer | Read reports in-app with Overview / Full Document / Relationship Graph / Raw Text tabs. |
| Entity Correlation | Entity extraction + Cytoscape relationship graph with Re-correlate. |
| Timeline Reconstruction | ThreatReplay event timeline with MITRE ATTACK mapping and Plotly visualization. |
| AI Investigation Summaries | Gemini-powered summaries, labelled AI-assisted, server-side key only. |
| Chain of Custody | Immutable audit log of every action (who, what, when, which resource). |
| Admin ↔ Investigator Workflow | Investigators submit cases (unique `SUB-…` reference) → admin accepts/rejects/requests info with a unique case number → examination → final report → feedback → closure across a 10-status lifecycle. |
| Final Reports & Feedback | Admin uploads immutable report versions; investigators track status, download reports and file feedback (stored separately — evidence and reports are never edited). |
| 15-Section Forensic Report | Admin generates a court-ready report **from saved module outputs only** — 15 fixed sections (Case Identification → Recommendations & Appendix), honest "Not Executed / Not Available / Not Applicable" placeholders, AI suggestions labelled unverified, professional PDF (sha256 recorded), draft → approve → release workflow with version history. |
| Case Detail & Report Pages | Real routes `/cases/:id` (Overview · Evidence · Analysis · Reports · Activity) and `/reports/:id` (15-section preview + workflow actions + PDF download) — both refresh-safe. |
| Case Assignment & Access Management | Admin-only dashboard to grant, revoke, re-assign and transfer access between investigators and review the complete assignment history — every case starts restricted; no hardcoded assignments. |
| Role-Side Notifications | Assignment, review, report and feedback events push in-app notifications to the right users. |
| Full Auth Lifecycle | Register, login/logout, password reset, email verification, delete account, data-deletion request. |
| API Keys | Hashed, expiring programmatic credentials with full create/delete lifecycle. |
| 4 Themes | forensic-dark, ocean-deep, forest-guardian, midnight-violet. |
| Cookie Consent | Real Essential/Analytics choices — no dark patterns, never blocks the page. |
| Privacy & Legal Pages | Privacy policy, terms of service, refund policy, contact, team, custom 404. |
| Accessibility & Mobile | Keyboard navigation, ARIA labels, 390 px responsive layout with drawer navigation. |

## 🛡️ 4. Forensic Principles (Security)

1. **Original evidence is never modified** — uploads are stored as working copies.
2. **Chain of custody** — every action is audit-logged with user, timestamp, and resource.
3. **Private storage** — evidence stored privately (local dev → Cloudflare R2 in prod).
4. **No binary execution** — metadata extraction is filesystem-level only.
5. **AI separated from verified findings** — Gemini summaries are clearly labelled AI-assisted, never admissible as verified forensic evidence.
6. **No secrets in frontend** — GEMINI_API_KEY and R2 credentials live only in backend `.env`, never committed (verified by automated bundle scan).
7. **No credentials on screen** — accounts are created through registration; nothing is advertised in the UI, README or docs.

## 🧠 5. Forensic & Technical Concepts Used

- Cryptographic Hashing (SHA-256 / SHA-512) and Integrity Verification
- Chain of Custody and Audit Trails
- Working-Copy Evidence Handling (write-once ingest)
- Metadata Extraction & Anomaly Detection
- Named Entity Recognition and Relationship Extraction
- Graph-Based Correlation (nodes = evidence/entities/findings/techniques)
- Incident Timeline Reconstruction
- MITRE ATTACK Technique Mapping
- Retrieval-grounded, Labeled AI Summaries (RAG-style, server-side)
- JWT Authentication, RBAC and bcrypt Password Hashing
- Pydantic Validation, SQLAlchemy ORM, REST API Design

## ⚙️ 6. System Architecture

The platform follows an ingest-once, verify-always architecture with three integrated engines.

### Evidence Processing Pipeline

1. **Ingestion:** upload staged as a working copy — the original file is never touched.
2. **Hashing:** SHA-256 and SHA-512 computed at ingest.
3. **Metadata Extraction:** filesystem-level inspection; suspicious binaries never executed.
4. **Text Extraction:** DOCX/PDF/txt/md/csv/json/xml/html parsed in-app.
5. **Case-Study Parsing:** 13 required sections, findings and evidence items identified.
6. **Entity Identification:** entities extracted and correlated into a relationship graph.
7. **Verification:** hashes re-checked on demand (single file or whole case).

### Investigation Pipeline

1. The investigator selects a case and its evidence.
2. **EvidenceFusion** builds the correlation graph (Cytoscape).
3. **ThreatReplay** reconstructs the timeline and maps MITRE ATTACK techniques.
4. **AntiTrace** re-verifies integrity and surfaces metadata anomalies.
5. **Gemini** produces an AI-assisted summary, clearly labelled as such.
6. Every step is written to the **chain-of-custody audit log**.

### Two-Role Case Workflow (Administrator ↔ Investigator)

```text
 INVESTIGATOR                              ADMINISTRATOR
 -------------                             -------------
 Submit New Case ──► SUB-YYYYMMDD-XXXXXX
 (title, nature, request, evidence,          review queue
  remarks) → pending_review ────────────►  accept │ reject │ request_info
      ▲                                          │
      │ respond (additional_info_required) ◄─────┘
      └──► pending_review ──────────────►  accept + UNIQUE case number
                                                   │ (duplicate → 409)
                                                   ▼
                        accepted → under_examination → report_in_progress
                                                   │
                        admin runs AntiTrace / EvidenceFusion / ThreatReplay,
                        uploads final report ──────► report_ready
                                                   │
 INVESTIGATOR: track status, download report,      │
 file feedback (own table, never edits the
 report/evidence) ──► feedback_submitted ◄─────────┘ admin responds /
                                                   revised report version
                        closed ◄────────────────── admin closes
```

### Report Generation & Approval Workflow (Administrator)

```text
 generate from SAVED module outputs only ──► DRAFT
   (regenerate refreshes an unreleased draft in place)
        │
        ├─ submit for approval ──► AWAITING ADMIN APPROVAL
        │                               │
        │                    approve ──┤── reject (reason required)
        │                               │        │
        │                               ▼        └──► back to DRAFT
        │                          APPROVED
        │                               │
        └────────────── release ────────┘ ──► RELEASED
                                              │
   assigned investigator: preview all 15 sections, download the
   PDF, file feedback  ◄──────────────────────┘

 After RELEASE the next generate creates v+1 (v1 stays retrievable).
 Submission alone NEVER completes a case; release moves it to report_ready.
```

- **Ten lifecycle statuses** on both dashboards: `submitted`, `pending_review`,
  `accepted`, `rejected`, `additional_info_required`, `under_examination`,
  `report_in_progress`, `report_ready`, `feedback_submitted`, `closed`.
- **Authorization is server-side and assignment-only**: `ensure_case_access()` in
  `backend/app/deps.py` gates every case/evidence/report/feedback/notification
  read and download — an investigator passes only with an **active
  `CaseAssignment` created by the Administrator** (admin always passes);
  submitting a case grants no access, and changing a Case ID, Report
  ID, URL or API request yields a generic `403`, not data.
- **Admin-only surface**: all cases, review queue, engines (EvidenceFusion,
  AntiTrace, ThreatReplay), AI summaries, audit log, report upload/release,
  investigator
  management, **Case Assignment & Access Management** (grant / revoke /
  re-assign / transfer + complete assignment history at
  `/access-management`), feedback responses.
- **Investigator surface**: submit case + track my submissions (status and
  review dialogue only), assigned cases, evidence on
  assigned cases, download admin-released reports, feedback + history, notifications.
- **Startup migration** (`migrate_legacy_roles_and_statuses` in
  `backend/app/main.py`, idempotent): any account role outside admin/investigator
  is normalized to `investigator`; legacy `open`/`archived` case rows become `closed` (unknown
  statuses become `pending_review`); the seed creates exactly three demo
  accounts — one administrator and two investigators (Investigator 1 and
  Investigator 2), each with its own unique password; credentials live
  server-side only in `seed_default_users` and are never written to the
  frontend, docs or config.
- **Both roles in one browser**: each tab pins its own session in
  `sessionStorage` (seeded from `localStorage` on first use — see
  `frontend/src/utils/session.js`), so an Administrator tab and an Investigator
  tab run side by side with independent tokens, navigation and data. Logout
  ends that tab's session only; a 401 clears only the affected tab.

### Architecture Overview

```text
        CASE STUDY DOCUMENTS / EVIDENCE FILES
                      |
                      v
          INGESTION (working copy only)
          original never modified
                      |
                      v
        SHA-256 / SHA-512 + METADATA EXTRACTION
                      |
                      v
             TEXT EXTRACTION & PARSING
             (13 sections, findings)
                      |
                      v
          ENTITY IDENTIFICATION + CORRELATION
                      |
        +-------------+-------------+----------------+
        |             |             |                |
        v             v             v                v
   ANTI-TRACE    EVIDENCEFUSION   THREATREPLAY   AI SUMMARY
   integrity     relationship     timeline +     (Gemini,
   re-verify     graph (Cytoscape) MITRE ATTACK   labelled)
        |             |             |                |
        +-------------+-------------+----------------+
                                  |
                                  v
                     CHAIN-OF-CUSTODY AUDIT LOG
                     (who · what · when · resource)
```

## 🛠️ 7. Technology Stack

| Technology | Purpose |
| --------------------- | ------------------------------------------------- |
| React 18 + Vite | Frontend single-page application |
| Tailwind CSS | Styling, 4 switchable themes, responsive layout |
| Cytoscape.js | Evidence relationship graphs |
| Plotly.js | Timeline / attack visualization |
| Python 3.10 | Core backend language |
| FastAPI | High-performance REST API |
| Pydantic | Request/response validation |
| SQLAlchemy | ORM and database access |
| SQLite | Demo database (PostgreSQL-ready via SQLAlchemy) |
| bcrypt + JWT | Password hashing and token auth |
| Google Gemini | AI-assisted investigation summaries (server-side only) |
| Cloudflare R2 | Production evidence storage (local FS in dev) |
| Playwright | Automated route / interaction / mobile audits |
| Git & GitHub | Version control |
| Netlify + Render | Frontend + backend hosting |

## 📁 8. Project Structure

```text
MINOR_PROJECT/
│
├── backend/                    # FastAPI forensic engine
│   └── app/
│       ├── main.py             # App entry, auto-seed, SPA fallback, /health
│       ├── config.py           # Settings (env-driven, secrets never hardcoded)
│       ├── database.py         # SQLAlchemy engine/session
│       ├── models.py           # SQLAlchemy models
│       ├── schemas.py          # Pydantic schemas
│       ├── security.py         # JWT create/decode
│       ├── auth.py             # bcrypt password hashing
│       ├── deps.py             # get_current_user, require_role, require_admin,
│       │                       # ensure_case_access (per-case authorization)
│       ├── notify.py           # in-app notification helper
│       ├── routers/            # auth, cases (submit/review/assign/share/
│       │                       # detail), assignments (history + transfer),
│       │                       # evidence, anti-trace, threat-replay,
│       │                       # investigation, audit, analyses (persisted
│       │                       # module runs), dashboard (8 counters),
│       │                       # reports (upload + 15-section generate +
│       │                       # approval workflow), feedback,
│       │                       # notifications, users
│       ├── services/           # evidence, anti-trace, threat-replay, ai,
│       │                       # module_runner (persisted runs), 
│       │                       # report_builder (15 sections), report_pdf
│       └── utils/              # file_handler, hash_utils, metadata_extractor
│
├── frontend/                   # React + Vite + Tailwind
│   ├── public/                 # logo.png, logo-mark.png (favicon)
│   └── src/
│       ├── App.jsx             # Routing + layout (sidebar/topbar)
│       ├── services/api.js     # Axios API client
│       ├── context/            # AuthContext, ThemeContext
│       ├── components/         # DocumentViewer, CookieConsent, ...
│       ├── pages/              # Login, Dashboard, Cases, CaseDetail,
│       │                       # SubmitCase, Submissions, Evidence,
│       │                       # Reports, ReportPreview, Investigators,
│       │                       # AccessManagement, Feedback,
│       │                       # Notifications, ...
│       ├── utils/errors.js     # Shared API error formatter
│       └── index.css           # 4 CSS-variable themes
│
├── Forensic_Case_Studies/      # 10 DOCX case studies + master index
├── docs/                       # ARCHITECTURE, API, INSTALLATION,
│                               # SECURITY, TESTING, DEPLOYMENT
├── _smoke/                     # Playwright audits + PDF report generator
│
├── test_documents.py           # Offline parser tests (13 sections, graph)
├── test_api.py                 # Local API round-trip tests
├── test_live.py                # Deployed backend end-to-end seeding
├── check_live.py               # Read-only live data integrity check
├── sweep_api.py                # 17-endpoint live API sweep
├── FINAL_REPORT.html           # Final submission report (HTML source)
├── EvidenceFusion_Final_Report.pdf
├── netlify.toml                # Netlify build + SPA redirect
├── render.yaml                 # Render blueprint (uvicorn + health check)
└── LICENSE
```

## 🚀 9. Installation and Setup

### Prerequisites

- Python 3.10 or later
- Node.js 18 or later
- Git

### Step 1: Clone the Repository

```bash
git clone https://github.com/forensicscyber13-hue/MINOR-PROJECT.git
cd MINOR-PROJECT
```

### Step 2: Backend

```powershell
cd backend
copy .env.example .env
# Add your GEMINI_API_KEY in .env if you want AI summaries (optional)
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### Step 3: Frontend

```powershell
cd frontend
npm install
npm run dev          # http://localhost:5173
```

Or build and let the backend serve it (single origin on :8000):

```powershell
cd frontend
npm run build        # backend serves /frontend/dist automatically
```

### Step 4: Access

- **Application:** http://127.0.0.1:8000
- **API docs:** http://127.0.0.1:8000/docs
- **Health:** http://127.0.0.1:8000/health
- **Accounts:** use **Create an account** on the login screen (new accounts are always *Investigator*; a default **admin + investigator** pair is seeded for local development — credentials exist only in the backend seed and are never published anywhere)

## 🧪 10. Testing and Verification

Every check below runs against the **live production deployment** unless
marked *local* — the mutating suites (`workflow_*`, `assignment_access`,
`report_*`) always run against a local stack with a fresh database and
never touch live data.

| Suite | Tool | Result |
|-------|------|--------|
| Offline case-study parsing | `test_documents.py` | 10/10 documents · 13 sections · findings + graph |
| Local API round-trip | `test_api.py` | auth, cases, evidence, content — pass |
| Live API endpoint sweep | `sweep_api.py` | **17/17 endpoints OK** (local + live) |
| Live Access Management endpoints (read-only) | `_smoke/live_assignments_check.py` | **14/14 PASS** (live: history/transfer gates, default-deny seed, unassigned 403s) |
| Admin↔Investigator API workflow | `_smoke/workflow_api_test.py` | **55/55 checks PASS** (fresh DB, local) |
| **Assignment-only access control (3 accounts × 14 scenarios)** | `_smoke/assignment_access_test.py` | **ALL CHECKS PASSED** (fresh DB, local) |
| Admin↔Investigator UI workflow (16 checks) | `_smoke/workflow_ui_test.js` | **16/16 PASS · 0 unexpected HTTP errors** |
| Dual-role session, same browser (2 tabs) | `_smoke/dual_session_test.js` | **5/5 PASS · both roles usable simultaneously** |
| Route audit (console/network) | `_smoke/route_audit.js` | **10/10 routes clean · 0 console errors** |
| Interaction audit (full journeys) | `_smoke/interact_audit.js` | **22/22 flows PASS · 0 console errors** |
| **15-section report system (API, 66 checks)** | `_smoke/report_system_test.py` | **66/66 PASS** (fresh DB, local) — generation from saved outputs, full workflow, versions, PDF, IDOR gates |
| **Report system UI (10 checks)** | `_smoke/report_ui_test.js` | **10/10 PASS** — 8 counters, case table/detail, 15 sections in order, workflow badges, investigator preview + PDF, unassigned blocked |
| Mobile audit 390×844 | `_smoke/mobile_audit.js` | **5/5 PASS · 0 console errors** |
| Live data integrity | `check_live.py` | **10/10 documents live** |
| Secret/credential scan | bundle + repo grep | clean — no keys, no passwords |

The 16-check UI workflow runs headless Chromium against the production bundle
(`frontend/dist-test`) served same-origin by `local_serve.py` and proxied to a
**local uvicorn with a fresh SQLite DB** — it covers: role-split navigation,
submission with evidence → `SUB-…`
reference, admin review (request-info → investigator response from the
**My Submissions tracking view** → accept with
duplicate-number 409), cross-investigator 403 on case/evidence/report APIs,
assignment + notification, evidence upload when assigned, engine/audit gating,
report upload → `report_ready`, report download by the **assigned**
investigator (unassigned submitter denied), feedback round-trip
(assigned investigator files → admin responds → report version untouched),
notifications
mark-all-read, and all 10 lifecycle statuses on both dashboards.

The 66-check report-system API suite and the 10-check report UI suite
prove the report pipeline end to end: a case is submitted, accepted,
assigned and run through all three forensic modules; the report is then
generated **strictly from those saved outputs** (the 15 sections appear in
the exact specified order, missing data renders as "Not Executed" /
"Not Available" / "Not Applicable", and the AI section is labelled
unverified); the draft walks draft → submit-for-approval → approve →
release through the real UI buttons with the status badge updating;
regenerating refreshes an unreleased draft in place while a post-release
generate creates the next version with history intact; the PDF downloads
as `{token}_Forensic_Report_v{version}.pdf`; the assigned investigator
previews all 15 sections while an unassigned investigator is blocked at
every layer (API 403/404, direct URL shows an error page with no leaked
content, the report never appears in their list); and the dashboard shows
all 8 role-scoped counters above a searchable, filterable case table.

The mandatory `assignment_access_test.py` proves the core security
requirement with **three accounts (admin, investigator A, investigator B)
and fourteen scenarios**: submission grants no access until the admin assigns;
the assignee accesses; a second investigator can neither reach nor discover
the case via list/search/direct API; cross-access and unassigned
report/evidence access always 403; revocation blocks every path
immediately (while audit + feedback survive); tampered ids/URLs,
self-grants and privilege endpoints never bypass; the admin retains
full access; the complete assignment history records every
grant/revoke/transfer/modify with admin + investigator + case ids;
access transfers between investigators atomically (loser blocked at
once, validations 400/404/409); the seeded demo case starts
**unassigned** (no hardcoded grants anywhere); revoked cases vanish
from the investigator's notifications immediately; search parameters
never widen results; and feedback is only accepted against an
Administrator-released report.

The 5-check dual-session test proves the two roles work **at the same time in
one browser**: Administrator in tab A, logout + Investigator login in tab B of
the same profile, then both tabs must keep their own identity, navigation and
data across client-side navigation and reloads (each tab pins its session in
`sessionStorage` via `frontend/src/utils/session.js`).

```powershell
# Offline: parse all 10 documents (13 sections + findings + graph)
python test_documents.py

# Deployed backend end-to-end (login -> case -> upload 10 -> content check)
python test_live.py

# Read-only integrity check of the deployed data
python check_live.py

# API sweep + Playwright audits
python sweep_api.py                 # add SWEEP_BASE=http://127.0.0.1:8005 for local
python _smoke/live_assignments_check.py  # read-only live gate: /assignments + default-deny seed
node _smoke/route_audit.js          # TARGET=http://127.0.0.1:9001 for local
node _smoke/interact_audit.js       # defaults to LIVE — set TARGET=http://127.0.0.1:9001 for local (it mutates)
node _smoke/mobile_audit.js

# Two-role workflow tests (local only — they mutate data)
python _smoke/workflow_api_test.py        # needs uvicorn on :8005, fresh DB
python _smoke/assignment_access_test.py   # 3 accounts × 14 security scenarios (same stack)
node _smoke/workflow_ui_test.js           # needs local_serve.py on :9001 + backend
node _smoke/dual_session_test.js          # admin + investigator tabs in ONE browser

# 15-section report system (local only — they mutate data)
python _smoke/report_system_test.py       # 66 API checks; ALWAYS set TARGET=http://127.0.0.1:8005 (defaults to live!)
node _smoke/report_ui_test.js             # 10 UI checks; TARGET=http://127.0.0.1:9001
```

> **Render note:** every git push redeploys the backend and wipes the free-tier SQLite DB.
> The API **re-seeds itself at startup** (`seed_case_studies` in `backend/app/main.py`):
> on an empty database it recreates the demo dataset — 3 accounts, the evidence-rich
> demo case `FC-LIVE-20261208` (10 case-study documents) **plus 5 workflow demo cases**
> spanning the lifecycle (`FC-DEMO-2601`…`2605`), every one of them **unassigned**, so the
> Access Management dashboard always opens with real cases to grant / revoke / transfer —
> verified live with a per-boot id in `/health`.

## 🌐 11. Deployment

| Piece | URL |
|-------|-----|
| Frontend | `https://minor-project-8i9f.netlify.app` |
| Backend API | `https://evidencefusion-api-6ggi.onrender.com` |
| Repository | `https://github.com/forensicscyber13-hue/MINOR-PROJECT` |

- **Frontend → Netlify:** `netlify.toml` auto-configures build, SPA redirect, security headers and `VITE_API_BASE_URL`.
- **Backend → Render:** `render.yaml` provisions uvicorn with a `/health` boot-id check.
- Add each new Netlify domain to Render's `ALLOWED_ORIGINS` (comma-separated), otherwise CORS blocks login.
- `VITE_*` variables are baked in at build time → redeploy after changing them.
- Netlify cannot run FastAPI — it hosts the static React build only.

Full steps: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## 🗺️ 12. Development Roadmap

- [X] Problem analysis and requirements
- [X] FastAPI backend (auth, RBAC, cases, evidence, audit)
- [X] Evidence ingestion with SHA-256/512 working-copy model
- [X] 10 forensic case studies with 13-section parsing
- [X] AntiTrace integrity verification + metadata anomaly detection
- [X] ThreatReplay timeline + MITRE ATTACK mapping
- [X] EvidenceFusion correlation engine + Cytoscape graphs
- [X] AI investigation summaries (server-side Gemini)
- [X] React frontend with 4 themes, all pages and states
- [X] Full auth lifecycle (register, reset, verify, delete account)
- [X] Cookie consent without dark patterns
- [X] Privacy / terms / refund / contact / team pages + custom 404
- [X] Mobile-responsive layout (390 px) with drawer navigation
- [X] Chain-of-custody audit log UI
- [X] Two-role Admin ↔ Investigator workflow (submit → review → examine → report → feedback → close)
- [X] Submission review queue with unique case numbers + 10-status lifecycle
- [X] Final report upload (immutable versions) + investigator feedback + notifications
- [X] 15-section forensic report generated strictly from saved module outputs + professional PDF (sha256 recorded) + draft → approve → release workflow with version history
- [X] Case detail page (`/cases/:id`, 5 tabs), report preview page (`/reports/:id`), role-scoped 8-counter dashboard, professional case table with search + status filter
- [X] Server-side, assignment-only per-case authorization (admin-granted `CaseAssignment` only) on every API — IDOR-proof, revocation immediate
- [X] Admin-controlled **Case Assignment & Access Management** section: dynamic grant/revoke/re-assign/transfer of any case to any investigator + complete assignment history — no hardcoded assignments anywhere
- [X] Automated QA: 17 API + 55 workflow API + 16 workflow UI + 3-account/14-scenario assignment security suite + 14 live Access Management checks + 66 report-system API + 10 report-system UI + 10 routes + 22 interactions + 5 mobile checks
- [X] Auto-seeding backend (demo data restores itself after every deploy)
- [X] Netlify + Render deployment, GitHub-published source
- [X] Final submission report (HTML + A4 PDF)

## 🔮 13. Future Enhancements

- Cloudflare R2 storage switch for production-scale evidence objects.
- PostgreSQL migration for multi-user durability beyond the demo database.
- Email delivery for verification/reset links (SMTP or Cloudflare Email Workers).
- Hybrid search over evidence (keyword + semantic) for large corpora.
- Multi-case dashboard analytics and cross-case correlation.
- Digitally signed report PDFs (detached signatures beyond the stored SHA-256/512 checksums).
- WebAuthn / 2FA for investigator accounts.

## 📄 14. License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.

---
<p align="center">
  <b>EvidenceFusion AI — From Raw Evidence to Courtroom-Ready Truth.</b>
  <br/>
  Built with React, FastAPI and Python.
</p>
