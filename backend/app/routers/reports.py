"""Final analysed reports: Administrator upload OR system-generated draft.

Every request re-verifies the caller's relationship to the case — a report
id is an identifier, never an authorization token. An Investigator can only
reach a report through an ACTIVE case assignment AND only once the
Administrator has RELEASED it (status == "released"): drafts, pending and
approved-but-unreleased reports are Administrator-only, and uploaded files
are released on upload (historical behaviour). Files are stored in a
private report store (never in the evidence store) and are immutable: a
revised report is a new version, existing versions are never overwritten.

Generated 15-section reports (kind == "generated") follow the explicit
workflow: draft -> pending_approval -> approved -> released, with an
optional rejection back to draft; every transition is server-validated.
"""
import json
import os
from typing import List

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user, require_admin, ensure_case_access, can_access_case
from app.services import evidence_service, report_builder, report_pdf
from app.utils import file_handler
from app.config import settings
from app import notify as notify_mod

router = APIRouter(tags=["reports"])

REPORT_ROOT = os.path.join(settings.STORAGE_LOCAL_ROOT, "reports")


def datetime_now():
    from datetime import datetime, timezone
    return datetime.now(timezone.utc)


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
        kind="upload",
        # An Administrator uploading the final report IS the release act
        # (historical behaviour, preserved): the file is released at once.
        status="released",
        released_by=current_user.id,
        released_at=datetime_now(),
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


def _is_released(rep: models.InvestigationReport) -> bool:
    """Released = the Administrator completed the workflow for this report.

    Legacy rows have their status backfilled to "released" at boot; an
    Administrator upload is stamped released at upload time; generated
    reports become released only through POST /reports/{id}/release."""
    return (rep.status or "released") == "released"


def _investigator_may_see(db: Session, user: models.User,
                          rep: models.InvestigationReport) -> bool:
    """Investigator visibility: active case assignment + released report."""
    if not can_access_case(db, user, rep.case):
        return False
    return _is_released(rep)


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
    return [r for r in rows if _is_released(r)]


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
    return [r for r in rows if _is_released(r)]


@router.get("/reports/{report_id}", response_model=schemas.ReportDetailOut)
def get_report(report_id: int, db: Session = Depends(get_db),
               current_user: models.User = Depends(get_current_user)):
    rep = _get_report(db, report_id)
    if current_user.role != "admin" and not _investigator_may_see(db, current_user, rep):
        raise HTTPException(status_code=403, detail="Not authorized for this report")
    return _detail(db, rep)


def _detail(db: Session, rep: models.InvestigationReport) -> schemas.ReportDetailOut:
    """Report metadata plus its stored 15-section content (generated only)."""
    detail = schemas.ReportDetailOut.model_validate(rep)
    if rep.kind == "generated" and rep.sections_json:
        try:
            sections = json.loads(rep.sections_json)
        except Exception:
            sections = []
        detail.sections = [
            schemas.ReportSectionOut(
                id=s.get("id", i),
                title=s.get("title", f"Section {i}"),
                blocks=s.get("blocks") or [],
            )
            for i, s in enumerate(sections, start=1)
        ]
    else:
        detail.sections = []
    return detail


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


# ---------------------------------------------------------------------------
# System-generated 15-section reports
# ---------------------------------------------------------------------------

def _latest_report(db: Session, case_id: int) -> models.InvestigationReport | None:
    return (
        db.query(models.InvestigationReport)
        .filter(models.InvestigationReport.case_id == case_id)
        .order_by(models.InvestigationReport.version.desc())
        .first()
    )


def _safe_case_token(case_number: str) -> str:
    import re as _re
    return _re.sub(r"[^A-Za-z0-9._-]+", "_", case_number)[:60] or "case_report"


@router.post("/cases/{case_id}/reports/generate", response_model=schemas.ReportDetailOut)
def generate_report(
    case_id: int,
    data: schemas.ReportGenerateIn | None = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Generate (or regenerate) the 15-section draft report for a case.

    Content is built ONLY from saved rows: case record, evidence hashes and
    metadata, persisted analysis runs/results, assignment history, audit
    records and report workflow timestamps. Missing module outputs render
    as "Not Executed" / "Not Available" / "Not Applicable" — never as
    invented findings. If the newest report is an unreleased draft (or a
    rejected draft), it is refreshed in place ("Regenerate Draft");
    otherwise a NEW version is created so released history is preserved."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if case.status == "rejected":
        raise HTTPException(
            status_code=409,
            detail=f"Case {case.case_number} was rejected — a report cannot "
                   "be generated for a rejected case.",
        )

    data = data or schemas.ReportGenerateIn()
    latest = _latest_report(db, case.id)
    now = datetime_now()

    if latest is not None and latest.kind == "generated" \
            and (latest.status or "draft") in ("draft", "rejected"):
        rep = latest                                   # Regenerate Draft
        rep.regeneration_count = (rep.regeneration_count or 0) + 1
        rep.generated_at = now
        rep.generated_by = current_user.id
        if data.title and data.title.strip():
            rep.title = data.title.strip()[:255]
        if data.notes is not None:
            rep.notes = data.notes.strip() or None
        rep.status = "draft"
        action = "regenerate_report"
    else:
        version = (
            db.query(models.InvestigationReport)
            .filter(models.InvestigationReport.case_id == case.id)
            .with_entities(models.InvestigationReport.version)
            .scalar() or 0
        ) + 1
        token = _safe_case_token(case.case_number)
        filename = f"{token}_Forensic_Report_v{version}.pdf"
        rep = models.InvestigationReport(
            case_id=case.id,
            uploaded_by=current_user.id,
            title=(data.title or "").strip()[:255]
                  or f"Forensic Examination Report — {case.case_number}",
            notes=(data.notes or "").strip() or None,
            version=version,
            original_filename=filename,
            stored_filename=filename,
            storage_path=os.path.join(REPORT_ROOT, f"case_{case.id}", filename),
            file_size=0,
            mime_type="application/pdf",
            kind="generated",
            status="draft",
            generated_by=current_user.id,
            generated_at=now,
        )
        db.add(rep)
        db.flush()
        action = "generate_report"

    # --- Build the 15 sections from saved data, then render the PDF ---
    sections = report_builder.build_sections(db, case, rep)
    rep.sections_json = json.dumps(sections)

    meta = {
        "report_title": rep.title,
        "case_number": case.case_number,
        "case_title": case.title,
        "report_id_text": f"RPT-{rep.id:04d}",
        "version": rep.version,
        "status": rep.status or "draft",
        "prepared_by": current_user.username,
        "generated_at": report_builder._dt(now),
    }
    out_path = os.path.join(REPORT_ROOT, f"case_{case.id}",
                            rep.stored_filename)
    try:
        stats = report_pdf.render_report_pdf(sections, meta, out_path)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Report content was saved but PDF rendering failed: {exc}",
        )
    rep.storage_path = stats["path"]
    rep.file_size = stats["file_size"]
    rep.mime_type = stats["mime_type"]
    rep.sha256 = stats["sha256"]
    rep.sha512 = stats["sha512"]

    _audit(db, current_user.id, action, rep.id,
           f"{action.replace('_', ' ').title()} v{rep.version} for "
           f"{case.case_number} (15 sections, sha256={rep.sha256})")
    # Drafts are Administrator-only: notify Administrators, never investors.
    notify_mod.notify(
        db, notify_mod.admin_ids(db), case.id, "report",
        f"Draft report v{rep.version} ({action.replace('_', ' ')}) for case "
        f"{case.case_number} is ready for verification.",
    )
    db.commit()

    fresh = _get_report(db, rep.id)
    return _detail(db, fresh)


def _transition_target(rep: models.InvestigationReport, action: str,
                       allowed: tuple[str, ...]) -> None:
    """Shared server-side state machine for generated-report transitions."""
    if rep.kind != "generated":
        raise HTTPException(
            status_code=409,
            detail="Uploaded reports are released on upload and do not "
                   "enter the approval workflow.",
        )
    current = rep.status or "draft"
    if current not in allowed:
        raise HTTPException(
            status_code=409,
            detail=f"Cannot {action} a report in status "
                   f"'{current.replace('_', ' ')}' (allowed: "
                   + ", ".join(s.replace("_", " ") for s in allowed) + ").",
        )


@router.post("/reports/{report_id}/submit-for-approval",
             response_model=schemas.ReportDetailOut)
def submit_for_approval(
    report_id: int,
    data: schemas.ReportTransitionIn | None = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Draft (or rejected) -> pending_approval: the report awaits verification."""
    rep = _get_report(db, report_id)
    _transition_target(rep, "submit for approval", ("draft", "rejected"))
    data = data or schemas.ReportTransitionIn()
    rep.status = "pending_approval"
    if data.note and data.note.strip():
        rep.approval_note = data.note.strip()
    _audit(db, current_user.id, "submit_report_approval", rep.id,
           f"Report v{rep.version} for {rep.case.case_number} submitted for "
           "administrator approval")
    db.commit()
    return _detail(db, _get_report(db, rep.id))


@router.post("/reports/{report_id}/approve", response_model=schemas.ReportDetailOut)
def approve_report(
    report_id: int,
    data: schemas.ReportTransitionIn | None = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """pending_approval -> approved: the Administrator verified the content."""
    rep = _get_report(db, report_id)
    _transition_target(rep, "approve", ("pending_approval",))
    data = data or schemas.ReportTransitionIn()
    rep.status = "approved"
    rep.approved_by = current_user.id
    rep.approved_at = datetime_now()
    if data.note and data.note.strip():
        rep.approval_note = data.note.strip()
    _audit(db, current_user.id, "approve_report", rep.id,
           f"Report v{rep.version} for {rep.case.case_number} approved"
           + (f" — {rep.approval_note}" if rep.approval_note else ""))
    db.commit()
    return _detail(db, _get_report(db, rep.id))


@router.post("/reports/{report_id}/reject", response_model=schemas.ReportDetailOut)
def reject_report(
    report_id: int,
    data: schemas.ReportTransitionIn,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """pending_approval -> rejected: changes requested; the draft can be
    regenerated (the rejection reason stays recorded on the report)."""
    rep = _get_report(db, report_id)
    _transition_target(rep, "reject", ("pending_approval",))
    note = (data.note or "").strip()
    if not note:
        raise HTTPException(
            status_code=400,
            detail="A reason is required when rejecting a report.",
        )
    rep.status = "rejected"
    rep.approval_note = note
    _audit(db, current_user.id, "reject_report", rep.id,
           f"Report v{rep.version} for {rep.case.case_number} rejected: {note}")
    notify_mod.notify(
        db, notify_mod.admin_ids(db), rep.case_id, "report",
        f"Report v{rep.version} for {rep.case.case_number} was rejected: {note}",
    )
    db.commit()
    return _detail(db, _get_report(db, rep.id))


@router.post("/reports/{report_id}/release", response_model=schemas.ReportDetailOut)
def release_report(
    report_id: int,
    data: schemas.ReportTransitionIn | None = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """approved -> released: the assigned Investigator may now read it,
    download the PDF and file feedback; the case becomes report-ready."""
    rep = _get_report(db, report_id)
    _transition_target(rep, "release", ("approved",))
    case = rep.case
    rep.status = "released"
    rep.released_by = current_user.id
    rep.released_at = datetime_now()

    # Release makes the case report-ready (a closed case stays closed).
    if case.status != "closed" and case.status != "report_ready":
        old = case.status
        case.status = "report_ready"
        db.add(models.AuditLog(
            user_id=current_user.id, action="case_status", resource_type="case",
            resource_id=case.id,
            details=f"Status of {case.case_number}: {old} -> report_ready",
        ))

    _audit(db, current_user.id, "release_report", rep.id,
           f"Report v{rep.version} '{rep.title}' released for {case.case_number}")
    notify_mod.notify(
        db, notify_mod.case_participants(db, case), case.id, "report",
        f"Report '{rep.title}' (v{rep.version}) has been released for case "
        f"{case.case_number}.",
    )
    db.commit()
    return _detail(db, _get_report(db, rep.id))
