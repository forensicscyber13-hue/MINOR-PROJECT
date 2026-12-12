# EvidenceFusion AI

<p align="center">
  <img src="frontend/public/logo.png" alt="EvidenceFusion AI — Intelligence · Synthesis · Truth" width="420" />
</p>

Intelligent Digital Forensics & Cyberattack Investigation Platform

**EvidenceFusion AI** is an advanced final-year project platform with three integrated forensic engines:

| Engine | Purpose |
|--------|---------|
| **EvidenceFusion** | Evidence ingestion, extraction, entity identification, correlation, relationship graphs, AI-assisted investigation |
| **AntiTrace** | SHA-256/SHA-512 integrity verification, metadata anomaly detection, chain of custody, audit trails |
| **ThreatReplay** | Incident timeline reconstruction, attack-pattern analysis, MITRE ATT&CK mapping, attack visualization |

## Highlights

- **Document Viewer** — upload a report (DOCX/PDF/txt/md/csv/json/xml/html) and read it in-app with
  Overview / Full Document / **Relationship Graph** (Cytoscape) / Raw Text tabs
- **10 forensic case studies** (FC-2026-001 … 010) covering murder, cybercrime, mobile forensics,
  financial fraud, fingerprint, bloodstain pattern, document forgery, drug/chemical, sexual assault
  and road-accident investigations — each with 13 required sections, findings and a relationship graph
- **4 switchable themes** — forensic-dark, ocean-deep, forest-guardian, midnight-violet
- **Real auth flow** — register, login/logout, password reset, email verification, delete account,
  data-deletion request, onboarding, cookie consent
- **Accessibility & mobile** — keyboard navigation, ARIA labels, 390 px responsive layout, custom 404
- **Privacy-first** — originals never modified, private storage, full chain-of-custody audit log

## Stack

- **Frontend**: React, Vite, Tailwind CSS, Cytoscape.js, Plotly.js
- **Backend**: Python, FastAPI, Pydantic, SQLAlchemy
- **Database**: SQLite (local dev) / PostgreSQL (production-ready via SQLAlchemy)
- **Storage**: Local filesystem (dev) → Cloudflare R2 (production)
- **AI**: Google Gemini API (server-side only; keys never exposed to frontend)
- **Auth**: JWT + RBAC (admin / investigator / viewer), bcrypt password hashing

## Quick Start (Local)

### Prerequisites
- Python 3.10+
- Node.js 18+
- Git

### 1. Backend
```powershell
# From the project root
cd backend
copy .env.example .env
# Edit .env and add your GEMINI_API_KEY if you want AI summaries
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev        # http://localhost:5173
```
Or build and serve together with the backend (single origin on :8000):
```powershell
cd frontend
npm run build
# The backend serves /frontend/dist automatically
```

### 3. Access
- **Application**: http://127.0.0.1:8000
- **API docs**: http://127.0.0.1:8000/docs
- **Accounts**: use **Create an account** on the login screen (a default admin is
  seeded for local development; no credentials are published here)

## Project Structure
```
MINOR_PROJECT/
├── backend/                 # FastAPI forensic engine
│   ├── app/
│   │   ├── main.py          # App entry, DB seeding, SPA fallback
│   │   ├── config.py        # Settings (env-driven, secrets never hardcoded)
│   │   ├── database.py      # SQLAlchemy engine/session
│   │   ├── models.py        # SQLAlchemy models
│   │   ├── schemas.py       # Pydantic schemas
│   │   ├── security.py      # JWT create/decode
│   │   ├── auth.py          # bcrypt password hashing
│   │   ├── deps.py          # get_current_user, require_role
│   │   ├── routers/         # auth, cases, evidence, anti-trace, threat-replay, investigation, audit
│   │   ├── services/        # evidence, anti-trace, threat-replay, ai (Gemini)
│   │   └── utils/           # file_handler, hash_utils, metadata_extractor, doc_text
│   ├── requirements.txt
│   └── .env.example
├── frontend/                # React + Vite + Tailwind
│   ├── public/              # logo.png, logo-mark.png (favicon)
│   ├── src/
│   │   ├── App.jsx          # Routing + layout (sidebar/topbar)
│   │   ├── services/api.js  # Axios API client
│   │   ├── context/         # AuthContext, ThemeContext
│   │   ├── components/      # DocumentViewer, CookieConsent, EmptyState, ...
│   │   ├── pages/           # Login, Register, Dashboard, Cases, Evidence, AntiTrace, ...
│   │   └── index.css        # 4 CSS-variable themes
│   └── dist/                # Production build (drag-and-drop deployable)
├── Forensic_Case_Studies/    # 10 DOCX case studies + Master_Index + TESTING_REPORT.md
├── docs/                    # ARCHITECTURE, API, INSTALLATION, SECURITY, TESTING, DEPLOYMENT
├── test_documents.py        # Offline parser tests (13 sections, graph)
├── test_api.py              # Local API tests
├── test_live.py             # End-to-end against the deployed backend (seeds 10 docs)
├── check_live.py            # Read-only live data integrity check
├── sweep_api.py             # API sweep: every endpoint exercised against the live backend
├── _smoke/                  # Playwright audits: route console/network + 22-flow interaction run
└── storage/                 # Private evidence working copies (dev)
```

## Forensic Principles (Security)
1. **Original evidence is never modified** — uploads are stored as working copies.
2. **Chain of custody** — every action is audit-logged with user, timestamp, and resource.
3. **Private storage** — evidence stored privately (local dev → Cloudflare R2 in prod).
4. **No binary execution** — metadata extraction is filesystem-level only; suspicious binaries are never executed.
5. **AI separated from verified findings** — Gemini summaries are clearly labeled as AI-assisted, never admissible as verified forensic evidence.
6. **No secrets in frontend** — GEMINI_API_KEY and R2 credentials live only in backend `.env`, never committed.
7. **No credentials on the login screen** — accounts are created through registration, never advertised in the UI.

## Case Studies & Testing

10 fictional case studies live in `Forensic_Case_Studies/` (DOCX) with a master index and a
results table in `Forensic_Case_Studies/TESTING_REPORT.md`.

```powershell
# Offline: parse all 10 documents (13 sections + findings + graph)
python test_documents.py

# Local API round-trip
python test_api.py

# Deployed backend end-to-end (login -> case -> upload 10 -> content check)
python test_live.py

# Read-only integrity check of the deployed data
python check_live.py
```

> **Render note:** every git push redeploys the backend and wipes the free-tier SQLite DB.
> The API now **re-seeds itself at startup** (`seed_case_studies` in `backend/app/main.py`):
> on an empty database it recreates the demo case and re-ingests the 10 case-study documents
> automatically. `python check_live.py` confirms it (`DATA INTACT: 10/10`); `python test_live.py`
> is only needed to top up a partially-seeded database.

## Deployment (Netlify + Render)
The frontend deploys to **Netlify** as a static site; the FastAPI backend runs on
**Render** (or any Python host). Full steps: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

**Current deployments**

| Piece | URL |
|-------|-----|
| Backend API | `https://evidencefusion-api-6ggi.onrender.com` |
| Frontend | `https://minor-project-8i9f.netlify.app` |

### Verification status

| Check | Result |
|-------|--------|
| API endpoint sweep (`sweep_api.py`) | 17/17 endpoints OK |
| Route audit (`_smoke/route_audit.js`) | 9/9 routes, 0 console errors, 0 failed requests |
| Interaction audit (`_smoke/interact_audit.js`) | 22/22 flows PASS (login, cases, upload, viewer, anti-trace, threat replay, graph, AI summary, audit, settings incl. API keys/preferences, themes, register, reset, contact, public pages, 404) |
| Case-study data (`check_live.py`) | 10/10 documents, 13 sections each, auto-restored after every deploy |

```bash
# 1. Push to GitHub
git push origin main

# 2. BACKEND — Render dashboard -> New -> Blueprint -> this repo
#    render.yaml provisions it (uvicorn + /health check).
#    Environment -> set ALLOWED_ORIGINS=https://your-site.netlify.app
#                  and GEMINI_API_KEY=<your key>
#    Copy the service URL, e.g. https://evidencefusion-api-6ggi.onrender.com

# 3. FRONTEND — Netlify -> Add new site -> Import an existing project
#    (netlify.toml auto-configures: base=frontend, publish=frontend/dist,
#     VITE_API_BASE_URL=https://evidencefusion-api-6ggi.onrender.com)
#    Alternative: drag-and-drop the prebuilt frontend/dist folder (no env needed).
#    NOTE: VITE_* vars are baked in at build time -> redeploy after changing.

# 4. IMPORTANT: add your new Netlify domain to Render's ALLOWED_ORIGINS
#    (comma-separated), otherwise CORS blocks login with HTTP 400.

# 5. Re-deploy the Netlify site and open the URL.
```

`netlify.toml` includes the SPA redirect (deep links such as `/dashboard`
survive refresh) plus security headers and immutable asset caching.
If `VITE_API_BASE_URL` is unset, the login form reports
*"API base URL is not configured"* instead of failing silently.

> Netlify cannot run FastAPI — it hosts the static React build only.
> The Python backend must run on a Python-capable host.

## Documentation
- `docs/ARCHITECTURE.md` — System architecture
- `docs/API.md` — Endpoint reference
- `docs/INSTALLATION.md` — Setup guide
- `docs/SECURITY.md` — Security model
- `docs/TESTING.md` — Test procedures
- `docs/DEPLOYMENT.md` — Netlify + Cloudflare deployment guide

## License
MIT — see LICENSE
