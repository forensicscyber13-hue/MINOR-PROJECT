import os
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.database import engine, Base, get_db
from app import models
from app.config import settings
from app.routers import auth, cases, evidence, anti_trace, threat_replay, investigation, audit
from app.deps import get_current_user, require_role
from app.auth import get_password_hash

# Create database tables (dev). In production use Alembic migrations.
Base.metadata.create_all(bind=engine)

app = FastAPI(title=settings.APP_NAME, version=settings.APP_VERSION)

# CORS - restrict to your deployed frontend origin in production via
# ALLOWED_ORIGINS (comma-separated) in backend/.env. "*" is the dev default.
# settings import above already loads .env into os.environ.
_origins_raw = os.getenv("ALLOWED_ORIGINS", "").strip()
if _origins_raw:
    _allowed_origins = [o.strip() for o in _origins_raw.split(",") if o.strip()]
    _allow_credentials = True
else:
    # Wildcard: browsers reject Access-Control-Allow-Origin: * together with
    # credentials, and auth here uses a bearer header (not cookies), so
    # credentials are disabled for the wildcard case.
    _allowed_origins = ["*"]
    _allow_credentials = False

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=_allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(cases.router)
app.include_router(evidence.router)
app.include_router(anti_trace.router)
app.include_router(threat_replay.router)
app.include_router(investigation.router)
app.include_router(audit.router)

# Serve built frontend (single-origin deployment)
FRONTEND_DIST = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "frontend",
    "dist",
)
INDEX_HTML = os.path.join(FRONTEND_DIST, "index.html")

API_PREFIXES = (
    "/auth/", "/cases/", "/evidence/", "/anti-trace/",
    "/threat-replay/", "/investigation/", "/audit/",
    "/docs", "/openapi.json", "/health", "/favicon.ico", "/assets",
)

# React Router paths (frontend routes). Some collide with API paths
# (e.g. /cases vs /cases/), so they are matched against the Accept header.
FRONTEND_ROUTES = {
    "/", "/login", "/dashboard", "/cases", "/evidence", "/anti-trace",
    "/threat-replay", "/evidence-fusion", "/investigation", "/audit",
}

if os.path.isdir(FRONTEND_DIST):
    ASSETS_DIR = os.path.join(FRONTEND_DIST, "assets")
    app.mount("/assets", StaticFiles(directory=ASSETS_DIR), name="assets")


@app.middleware("http")
async def spa_fallback(request, call_next):
    """Serve the React SPA for browser navigations, including routes whose
    paths collide with API endpoints (FastAPI would otherwise redirect
    /cases -> /cases/ and return a JSON 401 instead of the app)."""
    path = request.url.path
    accept = request.headers.get("accept", "")
    is_browser_nav = request.method == "GET" and "text/html" in accept

    if (
        is_browser_nav
        and path.rstrip("/") in FRONTEND_ROUTES
        and os.path.isfile(INDEX_HTML)
    ):
        return FileResponse(INDEX_HTML)

    response = await call_next(request)
    if (
        response.status_code == 404
        and not request.url.path.startswith(API_PREFIXES)
        and os.path.isfile(INDEX_HTML)
    ):
        return FileResponse(INDEX_HTML)
    return response


@app.on_event("startup")
def seed_default_users():
    """Seed a default admin and investigator for local development."""
    db = next(get_db())
    try:
        if not db.query(models.User).filter(models.User.username == "admin").first():
            admin = models.User(
                email="admin@evidencefusion.local",
                username="admin",
                hashed_password=get_password_hash("Admin@123"),
                role="admin",
                is_active=True,
            )
            db.add(admin)
        if not db.query(models.User).filter(models.User.username == "investigator").first():
            inv = models.User(
                email="investigator@evidencefusion.local",
                username="investigator",
                hashed_password=get_password_hash("Investigator@123"),
                role="investigator",
                is_active=True,
            )
            db.add(inv)
        if not db.query(models.User).filter(models.User.username == "viewer").first():
            viewer = models.User(
                email="viewer@evidencefusion.local",
                username="viewer",
                hashed_password=get_password_hash("Viewer@123"),
                role="viewer",
                is_active=True,
            )
            db.add(viewer)
        db.commit()
    finally:
        db.close()


@app.get("/health")
def health():
    return {"status": "healthy"}
