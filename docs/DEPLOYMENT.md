# Deployment - EvidenceFusion AI (Cloudflare)

## Quick start: Netlify (frontend) + Python host (backend)

Netlify hosts the **static React build only**. The FastAPI backend must run on a
Python-capable host (Render, Railway, Fly.io, Hugging Face Spaces, a VPS, or your
own machine). The frontend talks to it through `VITE_API_BASE_URL`.

### A. Deploy the frontend on Netlify
1. Push this repository to GitHub.
2. Netlify → **Add new site** → **Import an existing project** → select the repo.
3. Netlify reads `netlify.toml` automatically:
   - Base directory: `frontend`
   - Build command: `npm run build`
   - Publish directory: `frontend/dist`
4. **Site settings → Environment variables** → add:
   ```
   VITE_API_BASE_URL = https://your-backend-host.example.com
   ```
   Leave it **unset** only if the backend serves the SPA itself (single origin).
   `VITE_*` values are baked in at build time, so **re-deploy after changing**.
5. Deploy. `netlify.toml` already provides the SPA redirect so deep links like
   `/dashboard` work on refresh.

### B. Deploy the backend on Render (free)
`render.yaml` at the repo root provisions it automatically:
1. Render dashboard → **New** → **Blueprint** → connect this GitHub repo.
2. Render reads `render.yaml` and creates the `evidencefusion-api` service
   (`pip install -r requirements.txt` + `uvicorn app.main:app`).
3. **Environment** → add secrets:
   ```
   ALLOWED_ORIGINS = https://your-site.netlify.app
   GEMINI_API_KEY  = <your key>
   ```
   (`SECRET_KEY` is auto-generated; `DATABASE_URL`/`STORAGE_BACKEND` have defaults.)
4. Copy the service URL, e.g. `https://evidencefusion-api.onrender.com`.

Any other Python host works too (Railway, Fly.io, a VPS, your own machine):
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

### C. Verify
- `GET https://your-backend-host/health` → `{"status":"healthy"}`
- Open the Netlify URL → log in → Dashboard renders with real data.
- Browser devtools → Network: API calls must hit `VITE_API_BASE_URL`, not the
  Netlify domain.
- If `VITE_API_BASE_URL` is missing/wrong the login form shows:
  *"API base URL is not configured..."* instead of failing silently.

> **Demo note:** `SQLite` + `STORAGE_BACKEND=local` is fine for a client demo.
> Render's free tier has an **ephemeral disk** — data resets on redeploy/restart.
> Move to Postgres + Cloudflare R2 before storing real evidence.

> **Netlify cannot run FastAPI.** Netlify hosts the static React build only;
> the Python backend must run on a Python-capable host (step B).

---

## Target Architecture
```
Internet
   |
[Cloudflare Pages]  <-- React frontend (built static site)
   | HTTPS
[Cloudflare Workers] <-- API proxy / lightweight auth (optional)
   | HTTPS
[Cloudflare R2] <-- Private evidence storage (S3-compatible)
[External Python host] <-- FastAPI backend running native forensic libs
   | (SQLAlchemy → PostgreSQL or SQLite)
```

## Why not run native forensic code in Cloudflare Workers?
Cloudflare Workers is a V8 isolate environment. It does **not** support:
- Native Python forensic dependencies (e.g., libraries with C extensions)
- `sqlalchemy` with certain drivers, `cryptography`, `bcrypt` native modules
- Arbitrary file-system access outside the worker sandbox

Therefore, the Python/FastAPI backend (native forensic processing: hashing, metadata extraction, timeline, correlations) runs on a compatible Python host (VM, container, or Cloudflare Workers-compatible Python runtime where available). Cloudflare services are used for:
- **Pages**: frontend hosting (global CDN)
- **Workers**: optional API edge/proxy or lightweight endpoints
- **R2**: private, S3-compatible evidence object storage
- **D1 / external Postgres**: managed database (production)

## Environment (production)
Set in the backend host environment (never in frontend):
- `SECRET_KEY`, `ACCESS_TOKEN_EXPIRE_MINUTES`
- `DATABASE_URL` (Postgres connection string)
- `STORAGE_BACKEND=r2`
- `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
- `GEMINI_API_KEY`

## Steps
1. Build frontend: `cd frontend && npm run build`
2. Deploy `frontend/dist` to Cloudflare Pages.
3. Deploy backend FastAPI app to a Python-capable host.
4. Configure R2 bucket as private (no public access).
5. Point frontend `API_BASE` at the backend URL (or use a Worker proxy).
6. Restrict CORS `allow_origins` to your Pages domain.

## Local Development
Run backend on `127.0.0.1:8000` and frontend on `127.0.0.1:5173`, or single-origin via backend serving the built frontend (see `docs/INSTALLATION.md`).
