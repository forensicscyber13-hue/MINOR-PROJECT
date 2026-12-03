# EvidenceFusion AI

Intelligent Digital Forensics & Cyberattack Investigation Platform

**EvidenceFusion AI** is an advanced final-year project platform with three integrated forensic engines:

| Engine | Purpose |
|--------|---------|
| **EvidenceFusion** | Evidence ingestion, extraction, entity identification, correlation, relationship graphs, AI-assisted investigation |
| **AntiTrace** | SHA-256/SHA-512 integrity verification, metadata anomaly detection, chain of custody, audit trails |
| **ThreatReplay** | Incident timeline reconstruction, attack-pattern analysis, MITRE ATT&CK mapping, attack visualization |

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
- **Demo credentials**:
  - `admin` / `Admin@123` (admin)
  - `investigator` / `Investigator@123`
  - `viewer` / `Viewer@123`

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
│   │   └── utils/           # file_handler, hash_utils, metadata_extractor
│   ├── requirements.txt
│   └── .env.example
├── frontend/                # React + Vite + Tailwind
│   ├── src/
│   │   ├── App.jsx          # Routing + layout
│   │   ├── api.js           # Axios API client
│   │   ├── context/         # AuthContext
│   │   ├── pages/           # Login, Dashboard, Cases, Evidence, AntiTrace, ThreatReplay, EvidenceFusion, Investigation, Audit
│   │   └── index.css
│   └── dist/                # Production build
├── docs/                    # ARCHITECTURE, API, INSTALLATION, SECURITY, TESTING, DEPLOYMENT
├── storage/                 # Private evidence working copies (dev)
├── docs/... 
```

## Forensic Principles (Security)
1. **Original evidence is never modified** — uploads are stored as working copies.
2. **Chain of custody** — every action is audit-logged with user, timestamp, and resource.
3. **Private storage** — evidence stored privately (local dev → Cloudflare R2 in prod).
4. **No binary execution** — metadata extraction is filesystem-level only; suspicious binaries are never executed.
5. **AI separated from verified findings** — Gemini summaries are clearly labeled as AI-assisted, never admissible as verified forensic evidence.
6. **No secrets in frontend** — GEMINI_API_KEY and R2 credentials live only in backend `.env`, never committed.

## Deployment (Netlify + Render)
The frontend deploys to **Netlify** as a static site; the FastAPI backend runs on
**Render** (or any Python host). Full steps: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

```bash
# 1. Push to GitHub
git push origin main

# 2. BACKEND — Render dashboard -> New -> Blueprint -> this repo
#    render.yaml provisions it (uvicorn + /health check).
#    Environment -> set ALLOWED_ORIGINS=https://your-site.netlify.app
#                  and GEMINI_API_KEY=<your key>
#    Copy the service URL, e.g. https://evidencefusion-api.onrender.com

# 3. FRONTEND — Netlify -> Add new site -> Import an existing project
#    (netlify.toml auto-configures: base=frontend, publish=frontend/dist)
#    Site settings -> Environment variables
VITE_API_BASE_URL=https://evidencefusion-api.onrender.com
#    NOTE: VITE_* vars are baked in at build time -> redeploy after changing.

# 4. Re-deploy the Netlify site and open the URL.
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
