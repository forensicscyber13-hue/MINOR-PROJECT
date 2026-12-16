"""Final analysed reports: Administrator uploads, assigned parties download.

Every request re-verifies the caller's relationship to the case — a report
id is an identifier, never an authorization token. An Investigator can only
reach a report through an ACTIVE case assignment AND only once the
Administrator has released it (only Administrators can upload, so every
stored report is a released one; the check is enforced anyway). Files are
stored in a private report store (never in the evidence store) and are
immutable: a revised report is a new version, existing versions are never
overwritten.
"""
import os
from typing import List

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user, require_admin, ensure_case_access, can_access_case
from app.services import evidence_service
from app.utils import file_handler
from app.config import settings
from app import notify as notify_mod

router = APIRouter(tags=["reports"])

REPORT_ROOT = os.path.join(settings.STORAGE_LOCAL_ROOT, "reports")


def _audit(db, user_id, action, resource_id, details):
    db.add(models.AuditLog(
        user_id=user_id, action=action, resource_type="report",
        resource_id=resource_id, details=details,
    ))


def _get_report(db: Session, report_id: int) -> models.InvestigationReport:
    rep = (
        db.query(models.InvestigationReport)
        .options(
            joinedload(models.InvestigationReport.case)
            .joinedload(models.Case.owner),
            joinedload(models.InvestigationReport.uploader),
        )
        .filter(models.InvestigationReport.id == report_id)
        .first()
    )
    if not rep:
        raise HTTPException(status_code=404, detail="Report not found")
    return rep


@router.post("/cases/{case_id}/reports", response_model=schemas.ReportOut)
async def upload_report(
    case_id: int,
    file: UploadFile = File(...),
    title: str = Form(...),
    notes: str = Form(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Administrator uploads (or re-uploads a revised version of) the final report."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    title = (title or "").strip()
    if not title:
        raise HTTPException(status_code=400, detail="Report title is required")

    filename = file.filename or ""
    ext = os.path.splitext(filename)[1].lower()
    if not ext or ext not in settings.REPORT_EXTENSIONS:
        allowed = ", ".join(sorted(settings.REPORT_EXTENSIONS))
        raise HTTPException(
            status_code=400,
            detail=f"Report file must be one of: {allowed}",
        )

    # Stage with a hard size cap, then promote into the private report store.
    staging = os.path.join(settings.STORAGE_LOCAL_ROOT, "uploads")
    file_handler.ensure_dir(staging)
    staged = os.path.join(staging, file_handler.safe_filename(filename))
    limit = settings.MAX_UPLOAD_MB * 1024 * 1024
    size = 0
    try:
        with open(staged, "wb") as buffer:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > limit:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Report exceeds the {settings.MAX_UPLOAD_MB} MB upload limit",
                    )
                buffer.write(chunk)
        result = file_handler.promote_to_evidence(staged, REPORT_ROOT, case.id)
    except HTTPException:
        if os.path.exists(staged):
            os.remove(staged)
        raise

    last_version = (
        db.query(models.InvestigationReport)
        .filter(models.InvestigationReport.case_id == case.id)
        .count()
    )
    report = models.InvestigationReport(
        case_id=case.id,
        uploaded_by=current_user.id,
        title=title[:255],
        notes=(notes or "").strip() or None,
        version=last_version + 1,
        original_filename=file_handler.safe_filename(filename),
        stored_filename=result["stored_filename"],
        storage_path=result["stored_path"],
        file_size=result["file_size"],
        mime_type=result["mime_type"],
        sha256=result["sha256"],
        sha512=result["sha512"],
    )
    db.add(report)
    db.flush()

    # Uploading the final report marks the case report-ready (a closed case
    # stays closed — the Administrator re-opens it explicitly if needed).
    if case.status != "closed":
        old = case.status
        case.status = "report_ready"
        db.add(models.AuditLog(
            user_id=current_user.id, action="case_status", resource_type="case",
            resource_id=case.id,
            details=f"Status of {case.case_number}: {old} -> report_ready",
        ))

    _audit(db, current_user.id, "upload_report", report.id,
           f"Uploaded report v{report.version} '{report.title}' for {case.case_number} "
           f"(sha256={report.sha256})")
    notify_mod.notify(
        db, notify_mod.case_participants(db, case), case.id, "report",
        f"Final report '{report.title}' (v{report.version}) is ready for case {case.case_number}.",
    )
    db.commit()

    rep = _get_report(db, report.id)
    return rep


def _my_case_subquery(db: Session, user: models.User):
    """Cases the caller may see: Administrator (all) or ACTIVE assignment."""
    assigned = (
        db.query(models.CaseAssignment.case_id)
        .filter(
            models.CaseAssignment.user_id == user.id,
            models.CaseAssignment.status == "active",
        )
        .subquery()
    )
    return (
        db.query(models.Case.id)
        .filter(models.Case.id.in_(assigned))
        .subquery()
    )


def _released_by_admin(rep: models.InvestigationReport) -> bool:
    """A report counts as released only when an Administrator uploaded it."""
    return rep.uploader is not None and rep.uploader.role == "admin"


def _investigator_may_see(db: Session, user: models.User,
                          rep: models.InvestigationReport) -> bool:
    """Investigator visibility: active case assignment + admin-released report."""
    if not can_access_case(db, user, rep.case):
        return False
    return _released_by_admin(rep)


_REPORT_OPTIONS = (
    joinedload(models.InvestigationReport.case).joinedload(models.Case.owner),
    joinedload(models.InvestigationReport.uploader),
)


@router.get("/reports/", response_model=List[schemas.ReportOut])
def list_all_reports(db: Session = Depends(get_db),
                     current_user: models.User = Depends(require_admin)):
    """Administrator: every report in the system."""
    return (
        db.query(models.InvestigationReport)
        .options(*_REPORT_OPTIONS)
        .order_by(models.InvestigationReport.created_at.desc())
        .all()
    )


@router.get("/reports/mine", response_model=List[schemas.ReportOut])
def list_my_reports(db: Session = Depends(get_db),
                    current_user: models.User = Depends(get_current_user)):
    """Investigator: released reports for cases they are ASSIGNED to."""
    if current_user.role == "admin":
        return list_all_reports(db=db, current_user=current_user)
    case_ids = _my_case_subquery(db, current_user)
    rows = (
        db.query(models.InvestigationReport)
        .options(*_REPORT_OPTIONS)
        .filter(models.InvestigationReport.case_id.in_(case_ids))
        .order_by(models.InvestigationReport.created_at.desc())
        .all()
    )
    return [r for r in rows if _released_by_admin(r)]


@router.get("/cases/{case_id}/reports", response_model=List[schemas.ReportOut])
def list_case_reports(case_id: int, db: Session = Depends(get_db),
                      current_user: models.User = Depends(get_current_user)):
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    ensure_case_access(db, current_user, case)
    rows = (
        db.query(models.InvestigationReport)
        .options(*_REPORT_OPTIONS)
        .filter(models.InvestigationReport.case_id == case_id)
        .order_by(models.InvestigationReport.version.desc())
        .all()
    )
    if current_user.role == "admin":
        return rows
    return [r for r in rows if _released_by_admin(r)]


@router.get("/reports/{report_id}", response_model=schemas.ReportOut)
def get_report(report_id: int, db: Session = Depends(get_db),
               current_user: models.User = Depends(get_current_user)):
    rep = _get_report(db, report_id)
    if current_user.role != "admin" and not _investigator_may_see(db, current_user, rep):
        raise HTTPException(status_code=403, detail="Not authorized for this report")
    return rep


@router.get("/reports/{report_id}/download")
def download_report(report_id: int, db: Session = Depends(get_db),
                    current_user: models.User = Depends(get_current_user)):
    rep = _get_report(db, report_id)
    if current_user.role != "admin" and not _investigator_may_see(db, current_user, rep):
        raise HTTPException(status_code=403, detail="Not authorized for this report")

    path = rep.storage_path or ""
    if not os.path.isfile(path):
        candidate = os.path.join(REPORT_ROOT, f"case_{rep.case_id}", rep.stored_filename)
        if os.path.isfile(candidate):
            path = candidate
        else:
            raise HTTPException(
                status_code=410,
                detail="The stored report file is no longer present. Its record and hashes remain.",
            )

    _audit(db, current_user.id, "download_report", rep.id,
           f"Downloaded report v{rep.version} '{rep.title}' "
           f"for case {rep.case.case_number}")
    db.commit()
    return FileResponse(
        path,
        filename=rep.original_filename,
        media_type=rep.mime_type or "application/octet-stream",
    )
