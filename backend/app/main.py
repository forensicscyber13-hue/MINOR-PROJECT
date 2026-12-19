import os
import shutil
import traceback
import uuid
from pathlib import Path

from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import engine, Base, get_db
from app import models, schemas
from app.config import settings
from app.services import evidence_service
from app.routers import (
    auth, cases, evidence, anti_trace, threat_replay,
    investigation, audit, auth_extended, users,
    reports, feedback, notifications, assignments,
    analyses, dashboard,
)
from app.deps import get_current_user, require_role
from app.auth import get_password_hash

# Create database tables (dev). In production use Alembic migrations.
Base.metadata.create_all(bind=engine)


def _migrate_add_missing_columns() -> None:
    """Add columns introduced after a table was first created.

    SQLite's CREATE TABLE IF NOT EXISTS never alters an existing table, so a
    schema change (e.g. adding users.is_verified) would otherwise crash the
    app on an existing database file. Best-effort and idempotent.
    """
    try:
        from sqlalchemy import inspect

        metadata = models.Base.metadata
        insp = inspect(engine)
        for table in metadata.tables.values():
            name = table.name
            try:
                existing = {c["name"] for c in insp.get_columns(name)}
            except Exception:
                continue
            missing = [c for c in table.columns if c.name not in existing]
            for col in missing:
                col_type = col.type.compile(engine.dialect)
                # SQLite cannot ALTER a column into NOT NULL without a usable
                # literal default, and server defaults here are Python
                # callables (lambdas) which are not valid SQL. Add the column
                # as nullable; the ORM always writes a value on insert.
                stmt = f'ALTER TABLE "{name}" ADD COLUMN "{col.name}" {col_type}'
                try:
                    with engine.begin() as conn:
                        conn.execute(text(stmt))
                    print(f"[migrate] added {name}.{col.name}")
                except Exception as alter_exc:
                    print(f"[migrate] {name}.{col.name} skipped: {alter_exc}")
    except Exception as exc:  # pragma: no cover - defensive
        print(f"[migrate] skipped: {exc}")


_migrate_add_missing_columns()


app = FastAPI(title=settings.APP_NAME, version=settings.APP_VERSION)

# ---- Security middleware ----
# Trusted host header validation (restrict in production)
_allowed_hosts = os.getenv("ALLOWED_HOSTS", "*").strip()
if _allowed_hosts != "*":
    app.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=[h.strip() for h in _allowed_hosts.split(",") if h.strip()],
    )

# CORS - restrict to your deployed frontend origin in production via
# ALLOWED_ORIGINS (comma-separated) in backend/.env. "*" is the dev default.
_origins_raw = os.getenv("ALLOWED_ORIGINS", "").strip()
if _origins_raw:
    _allowed_origins = [o.strip() for o in _origins_raw.split(",") if o.strip()]
    _allow_credentials = True
else:
    _allowed_origins = ["*"]
    _allow_credentials = False

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=_allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---- Security headers middleware ----
@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    # CSP: allow self + inline styles needed by Tailwind + your backend domain
    csp = (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline' 'unsafe-eval'; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: https:; "
        "connect-src 'self' https:; "
        "font-src 'self' https: data:; "
        "frame-ancestors 'none';"
    )
    response.headers["Content-Security-Policy"] = csp
    return response


# ---- Routers ----
app.include_router(auth.router)
app.include_router(auth_extended.router)
app.include_router(users.router)
app.include_router(cases.router)
app.include_router(evidence.router)
app.include_router(anti_trace.router)
app.include_router(threat_replay.router)
app.include_router(investigation.router)
app.include_router(audit.router)
app.include_router(reports.router)
app.include_router(feedback.router)
app.include_router(notifications.router)
app.include_router(assignments.router)
app.include_router(analyses.router)
app.include_router(dashboard.router)


# Serve built frontend (single-origin deployment)
FRONTEND_DIST = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "frontend",
    "dist",
)
INDEX_HTML = os.path.join(FRONTEND_DIST, "index.html")

API_PREFIXES = (
    "/auth/", "/users/", "/cases/", "/evidence/", "/anti-trace/",
    "/threat-replay/", "/investigation/", "/audit/", "/assignments",
    "/reports", "/feedback", "/notifications",
    "/dashboard", "/analyses",
    "/docs", "/openapi.json", "/health", "/favicon.ico", "/assets",
)

# React Router paths (frontend routes). Some collide with API paths
# (e.g. /cases vs /cases/), so they are matched against the Accept header.
FRONTEND_ROUTES = {
    "/", "/login", "/dashboard", "/cases", "/evidence", "/anti-trace",
    "/threat-replay", "/evidence-fusion", "/investigation", "/audit",
    "/submit-case", "/submissions", "/reports", "/investigators",
    "/access-management",
    "/feedback", "/notifications",
    "/reset-password", "/verify-email", "/settings", "/settings/profile",
    "/settings/api-keys", "/settings/preferences", "/settings/data-deletion",
    "/onboarding", "/privacy", "/terms", "/refund", "/contact", "/team",
    "/404",
}

# SPA detail routes with a dynamic id (/cases/12, /reports/3): browser
# navigations to them must return index.html (deep links + refresh work),
# while API fetches to the same paths keep hitting the JSON endpoints.
_DYNAMIC_SPA_PREFIXES = ("/cases/", "/reports/")


def _is_dynamic_spa_route(path: str) -> bool:
    if not path.startswith(_DYNAMIC_SPA_PREFIXES):
        return False
    parts = [p for p in path.split("/") if p]
    return len(parts) == 2 and parts[1].isdigit()

if os.path.isdir(FRONTEND_DIST):
    ASSETS_DIR = os.path.join(FRONTEND_DIST, "assets")
    app.mount("/assets", StaticFiles(directory=ASSETS_DIR), name="assets")


@app.middleware("http")
async def spa_fallback(request: Request, call_next):
    """Serve the React SPA for browser navigations, including routes whose
    paths collide with API endpoints (FastAPI would otherwise redirect
    /cases -> /cases/ and return a JSON 401 instead of the app)."""
    path = request.url.path
    accept = request.headers.get("accept", "")
    is_browser_nav = request.method == "GET" and "text/html" in accept

    if (
        is_browser_nav
        and (path.rstrip("/") in FRONTEND_ROUTES or _is_dynamic_spa_route(path))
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
    """Seed the demo accounts (admin, investigator, investigator2) at boot.

    Only two roles exist: administrator and investigator — but three demo
    accounts, each with its OWN unique password so a reviewer can sign in
    as all three side by side:
      * admin          -> Admin@123         (Administrator)
      * investigator   -> Investigator@123  (Investigator 1)
      * investigator2  -> Investigator@1122 (Investigator 2)
    Credentials live only in this server-side seed; they are never written
    to the frontend, docs or config. Not just for local development:
    seed_case_studies() below depends on the admin account
    existing, so production containers seed these too whenever Render's
    ephemeral disk comes up empty. Existing users are never touched.
    """
    db = next(get_db())
    try:
        if not db.query(models.User).filter(models.User.username == "admin").first():
            admin = models.User(
                email="admin@evidencefusion.local",
                username="admin",
                hashed_password=get_password_hash("Admin@123"),
                role="admin",
                is_active=True,
                is_verified=True,
            )
            db.add(admin)
        if not db.query(models.User).filter(models.User.username == "investigator").first():
            inv = models.User(
                email="investigator@evidencefusion.local",
                username="investigator",
                hashed_password=get_password_hash("Investigator@123"),
                role="investigator",
                is_active=True,
                is_verified=True,
            )
            db.add(inv)
        if not db.query(models.User).filter(models.User.username == "investigator2").first():
            inv2 = models.User(
                email="investigator2@evidencefusion.local",
                username="investigator2",
                hashed_password=get_password_hash("Investigator@1122"),
                role="investigator",
                is_active=True,
                is_verified=True,
            )
            db.add(inv2)
        db.commit()
    finally:
        db.close()


@app.on_event("startup")
def migrate_legacy_roles_and_statuses():
    """Normalize stray account roles and the legacy case statuses.

    * Any account whose role is not `admin`/`investigator` is re-homed as
      `investigator` — only those two roles exist in the system.
    * Legacy `open` / `archived` cases move to `closed` so every row uses
      the submission lifecycle: submitted, pending_review, accepted, rejected,
      additional_info_required, under_examination, report_in_progress,
      report_ready, feedback_submitted, closed.
    Idempotent; runs on every boot.
    """
    db = next(get_db())
    try:
        stray = (
            db.query(models.User)
            .filter(models.User.role.notin_(("admin", "investigator")))
            .all()
        )
        for u in stray:
            print(f"[migrate] normalized account role '{u.role}' -> investigator ({u.username})")
            u.role = "investigator"
        legacy_cases = (
            db.query(models.Case)
            .filter(models.Case.status.notin_(tuple(schemas.CASE_STATUSES)))
            .all()
        )
        for c in legacy_cases:
            new_status = "closed" if c.status in ("open", "archived", "closed") else "pending_review"
            print(f"[migrate] case {c.case_number}: status '{c.status}' -> '{new_status}'")
            c.status = new_status
        db.commit()
    except Exception as exc:  # pragma: no cover - defensive
        print(f"[migrate] legacy data migration skipped: {exc}")
    finally:
        db.close()


@app.on_event("startup")
def migrate_case_assignments():
    """Upgrade legacy case-assignment rows to the assignment-only model.

    * The old ``granted_by`` column is copied into ``assigned_by``.
    * Rows written by the old share endpoint have no status/timestamps —
      they become active grants dated at creation (access is preserved for
      legitimately shared cases, and every future change goes through the
      assign/revoke endpoints).
    * Cases carrying the old ``assigned_to`` pointer without a row get their
      assignment record reconstructed, so an existing assignment keeps
      working under the new enforcement.
    Idempotent; runs on every boot. Existing user data is never touched.
    """
    db = next(get_db())
    try:
        from sqlalchemy import inspect as sa_inspect

        insp = sa_inspect(engine)
        cols = {c["name"] for c in insp.get_columns("case_assignments")}
        # Fresh databases never had the legacy columns — only run the
        # statements whose source column actually exists.
        if "assigned_by" in cols and "granted_by" in cols:
            db.execute(text(
                "UPDATE case_assignments SET assigned_by = granted_by "
                "WHERE assigned_by IS NULL"
            ))
        if "status" in cols:
            db.execute(text(
                "UPDATE case_assignments SET status = 'active' WHERE status IS NULL"
            ))
        if "assigned_at" in cols and "created_at" in cols:
            db.execute(text(
                "UPDATE case_assignments SET assigned_at = created_at WHERE assigned_at IS NULL"
            ))
        if "permissions" in cols:
            db.execute(text(
                "UPDATE case_assignments SET permissions = 'full' WHERE permissions IS NULL"
            ))

        # Reconstruct missing rows for legacy assigned_to pointers.
        admin = (
            db.query(models.User)
            .filter(models.User.role == "admin", models.User.is_active.is_(True))
            .first()
        )
        if admin:
            assigned_cases = (
                db.query(models.Case)
                .filter(models.Case.assigned_to.isnot(None))
                .all()
            )
            for c in assigned_cases:
                exists = (
                    db.query(models.CaseAssignment)
                    .filter(
                        models.CaseAssignment.case_id == c.id,
                        models.CaseAssignment.user_id == c.assigned_to,
                        models.CaseAssignment.status == "active",
                    )
                    .first()
                )
                if not exists:
                    db.add(models.CaseAssignment(
                        case_id=c.id, user_id=c.assigned_to,
                        assigned_by=admin.id, status="active",
                        permissions="full",
                    ))
                    print(f"[migrate] reconstructed assignment row for case {c.case_number}")
        db.commit()
    except Exception as exc:  # pragma: no cover - defensive
        print(f"[migrate] case assignment upgrade skipped: {exc}")
        db.rollback()
    finally:
        db.close()


@app.on_event("startup")
def migrate_report_workflow():
    """Backfill the report-workflow columns added with generated reports.

    Existing rows are Administrator uploads that were 'released' by virtue
    of being uploaded (the historical behaviour), so they are stamped
    kind='upload', status='released' — data is never deleted and a row's
    status is never changed again by this migration. Idempotent."""
    db = next(get_db())
    try:
        from sqlalchemy import inspect as sa_inspect

        insp = sa_inspect(engine)
        cols = {c["name"] for c in insp.get_columns("investigation_reports")}
        if "kind" in cols:
            db.execute(text(
                "UPDATE investigation_reports SET kind = 'upload' WHERE kind IS NULL"
            ))
        if "status" in cols:
            db.execute(text(
                "UPDATE investigation_reports SET status = 'released' WHERE status IS NULL"
            ))
        if "regeneration_count" in cols:
            db.execute(text(
                "UPDATE investigation_reports SET regeneration_count = 0 "
                "WHERE regeneration_count IS NULL"
            ))
        db.commit()
    except Exception as exc:  # pragma: no cover - defensive
        print(f"[migrate] report workflow backfill skipped: {exc}")
        db.rollback()
    finally:
        db.close()


@app.on_event("startup")
def seed_case_studies():
    """Re-create the 10 demo case-study documents whenever the database is empty.

    Render's free tier wipes SQLite on every deploy/restart, so the demo data
    must rebuild itself at boot instead of relying on a manual re-seed. Runs
    only when there are no cases at all — user-created data is never touched.
    """
    db = next(get_db())
    try:
        if db.query(models.Case).count() > 0:
            return  # data present — nothing to do
        admin = db.query(models.User).filter(models.User.username == "admin").first()
        if not admin:
            return  # seed_default_users() runs first; without an owner we wait for next boot
        docs_dir = Path(__file__).resolve().parents[2] / "Forensic_Case_Studies"
        docs = sorted(p for p in docs_dir.glob("*.docx") if p.name != "Master_Index.docx")
        if not docs:
            print("seed_case_studies: no case-study documents found at", docs_dir)
            return

        case = evidence_service.create_case(
            db,
            schemas.CaseCreate(
                case_number="FC-LIVE-20261208",
                title="Live Verification - Forensic Case Study Documents",
                description="Ten case-study documents ingested automatically at startup.",
            ),
            admin.id,
            status="closed",  # completed demo dataset, not a workflow submission
        )
        # ingest_evidence() MOVES the staged file, so stage copies — never the
        # git-tracked originals in Forensic_Case_Studies/.
        staging = Path(settings.STORAGE_LOCAL_ROOT) / "uploads"
        staging.mkdir(parents=True, exist_ok=True)
        for doc in docs:
            staged = staging / doc.name
            shutil.copy2(doc, staged)
            evidence_service.ingest_evidence(db, case.id, str(staged), admin.id)
        count = db.query(models.Evidence).filter(models.Evidence.case_id == case.id).count()

        # Workflow demo cases spanning the 10-status lifecycle, so the
        # Administrator's Case Assignment & Access Management dashboard opens
        # with real material to grant / revoke / transfer after every deploy.
        # NO predefined/hardcoded assignment: every case below starts
        # RESTRICTED like any other — visible to the Administrator alone
        # until access is granted dynamically from the dashboard.
        demo_cases = [
            ("FC-DEMO-2601", "Ransomware Intrusion - Municipal Network",
             "Municipal workstations encrypted overnight; triage and examination in progress.",
             "under_examination"),
            ("FC-DEMO-2602", "Insider Data Exfiltration - Financial Services",
             "Departing employee exported customer records; final report awaiting admin release.",
             "report_ready"),
            ("FC-DEMO-2603", "Mobile Device Seizure - Narcotics Trafficking",
             "Seized handsets queued for triage; awaiting administrator review before assignment.",
             "submitted"),
            ("FC-DEMO-2604", "IoT Botnet C2 Attribution",
             "Camera fleet beaconing to a suspected C2; correlation and timeline pending.",
             "pending_review"),
            ("FC-DEMO-2605", "Payment Fraud - Card Skimmer Ring",
             "ATM skimmer network examined; report issued and feedback cycle underway.",
             "feedback_submitted"),
        ]
        for demo_number, demo_title, demo_desc, demo_status in demo_cases:
            evidence_service.create_case(
                db,
                schemas.CaseCreate(
                    case_number=demo_number,
                    title=demo_title,
                    description=demo_desc,
                ),
                admin.id,
                status=demo_status,
            )

        # NO predefined/hardcoded assignment: the demo dataset starts
        # RESTRICTED like every other case — visible to the Administrator
        # alone until an Administrator grants access dynamically from the
        # Case Assignment & Access Management dashboard.
        print(f"seed_case_studies: restored case {case.case_number} with {count} documents plus "
              f"{len(demo_cases)} workflow demo cases (all unassigned — admin grants access explicitly)")
    except Exception:
        # Never take the API down over demo data — log and continue.
        print("seed_case_studies FAILED:\n" + traceback.format_exc())
    finally:
        db.close()


# Unique per process start — lets deploy checks prove a *new* boot happened
# (Render's free tier redeploys wipe SQLite; seed_case_studies rebuilds it).
BOOT_ID = uuid.uuid4().hex[:12]


@app.get("/health")
def health():
    # boot_id lets any client confirm that a fresh deploy (and therefore the
    # startup auto-seed) has actually happened after a push to main
    return {"status": "healthy", "boot_id": BOOT_ID}