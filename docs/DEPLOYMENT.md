# Deployment — EvidenceFusion AI (Cloudflare)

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
