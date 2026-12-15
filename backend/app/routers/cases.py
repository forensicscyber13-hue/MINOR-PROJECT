"""Case lifecycle routes: submission, admin review, status, assignment, sharing.

Authorization model
-------------------
* POST /cases/             -> Administrator only (direct case creation).
* POST /cases/submit       -> Investigator only (submission for review).
* Everything case-scoped   -> ensure_case_access(): admin, owner, assigned
                              or explicitly shared investigator.
* Review/status/assign/share endpoints are Administrator-only.
A case id or case number is never an authorization token.
"""
import os
import secrets
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session

from app.database import get_db
from app import models, schemas
from app.services import evidence_service
from app.deps import (
    get_current_user,
    require_admin,
    require_role,
    ensure_case_access,
)
from app.config import settings
from app.utils import file_handler
from app import notify as notify_mod

router = APIRouter(prefix="/cases", tags=["cases"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _new_submission_ref(db: Session) -> str:
    """Unique submission reference: SUB-YYYYMMDD-XXXXXX."""
    day = _now().strftime("%Y%m%d")
    for _ in range(50):
        ref = f"SUB-{day}-{secrets.token_hex(3).upper()}"
        clash = (
            db.query(models.Case)
            .filter(models.Case.submission_ref == ref)
            .first()
        )
        if not clash:
            return ref
    raise HTTPException(status_code=500, detail="Could not allocate a submission reference")


def _audit(db: Session, user_id: int | None, action: str, resource_type: str,
           resource_id: int, details: str) -> None:
    # Staged only — callers commit once so audit + change are atomic.
    db.add(models.AuditLog(
        user_id=user_id, action=action, resource_type=resource_type,
        resource_id=resource_id, details=details,
    ))


# ---------------------------------------------------------------------------
# Case creation
# ---------------------------------------------------------------------------


@router.post("/", response_model=schemas.CaseOut)
def create_case(case_in: schemas.CaseCreate, db: Session = Depends(get_db),
                current_user: models.User = Depends(require_admin)):
    """Administrator creates a case directly (case number assigned up-front)."""
    existing = (
        db.query(models.Case)
        .filter(models.Case.case_number == case_in.case_number)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f'Case number "{case_in.case_number}" already exists. Please use a unique case number.',
        )
    return evidence_service.create_case(
        db, case_in, current_user.id, status="accepted"
    )


@router.post("/submit", response_model=schemas.SubmissionOut)
def submit_case(
    title: str = Form(...),
    nature_of_investigation: str = Form(...),
    investigation_request: str = Form(...),
    description: str = Form(None),
    case_details: str = Form(None),
    remarks: str = Form(None),
    files: List[UploadFile] = File(default=[]),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["investigator"])),
):
    """Investigator submits a new case (with evidence) for Admin examination.

    The case gets a unique submission reference and starts its life in the
    review queue; the Administrators are notified in-app.
    """
    title = (title or "").strip()
    nature = (nature_of_investigation or "").strip()
    request_text = (investigation_request or "").strip()
    errors = []
    if not title:
        errors.append("Case title is required.")
    if not nature:
        errors.append("Nature / type of investigation is required.")
    if not request_text:
        errors.append("Investigation request is required.")
    if errors:
        raise HTTPException(status_code=400, detail=" ".join(errors))

    ref = _new_submission_ref(db)
    case = models.Case(
        # Until the Administrator assigns a real case number the submission
        # reference doubles as the display identifier.
        case_number=ref,
        title=title[:255],
        description=(description or "").strip() or None,
        status="pending_review",
        owner_id=current_user.id,
        submission_ref=ref,
        nature_of_investigation=nature[:255],
        investigation_request=request_text,
        case_details=(case_details or "").strip() or None,
        remarks=(remarks or "").strip() or None,
        submitted_at=_now(),
    )
    db.add(case)
    db.flush()  # allocate case.id before evidence ingest

    # Evidence files: staged, validated and ingested as read-only working copies.
    uploaded, file_errors = 0, []
    staging = os.path.join(settings.STORAGE_LOCAL_ROOT, "uploads")
    file_handler.ensure_dir(staging)
    for uf in files or []:
        if not uf or not uf.filename:
            continue
        ext = os.path.splitext(uf.filename)[1].lower()
        if not ext or ext not in settings.ALLOWED_EXTENSIONS:
            file_errors.append(f"{uf.filename}: file type not allowed")
            continue
        staged = os.path.join(staging, file_handler.safe_filename(uf.filename))
        try:
            size = 0
            limit = settings.MAX_UPLOAD_MB * 1024 * 1024
            with open(staged, "wb") as buffer:
                while chunk := uf.file.read(1024 * 1024):
                    size += len(chunk)
                    if size > limit:
                        raise ValueError(
                            f"file exceeds the {settings.MAX_UPLOAD_MB} MB upload limit"
                        )
                    buffer.write(chunk)
            evidence_service.ingest_evidence(db, case.id, staged, current_user.id)
            uploaded += 1
        except ValueError as exc:
            file_errors.append(f"{uf.filename}: {exc}")
        except Exception:
            file_errors.append(f"{uf.filename}: could not be ingested")
        finally:
            if os.path.exists(staged):
                os.remove(staged)

    _audit(
        db, current_user.id, "submit_case", "case", case.id,
        f"Submitted {ref} for review ({title}) — {uploaded} evidence file(s)",
    )
    notify_mod.notify(
        db, notify_mod.admin_ids(db), case.id, "submission",
        f"New case submission {ref}: {title}",
    )
    db.commit()

    fresh = evidence_service.get_case(db, case.id)
    return {
        "case": fresh,
        "evidence_uploaded": uploaded,
        "file_errors": file_errors,
    }


# ---------------------------------------------------------------------------
# Listing / reading
# ---------------------------------------------------------------------------


@router.get("/", response_model=List[schemas.CaseOut])
def list_cases(db: Session = Depends(get_db),
               current_user: models.User = Depends(get_current_user)):
    return evidence_service.list_cases(db, current_user)


@router.get("/{case_id}", response_model=schemas.CaseOut)
def get_case(case_id: int, db: Session = Depends(get_db),
             current_user: models.User = Depends(get_current_user)):
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return ensure_case_access(db, current_user, case)


@router.patch("/{case_id}", response_model=schemas.CaseOut)
def update_case(case_id: int, case_in: schemas.CaseUpdate,
                db: Session = Depends(get_db),
                current_user: models.User = Depends(require_admin)):
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if case_in.title is not None:
        case.title = case_in.title
    if case_in.description is not None:
        case.description = case_in.description
    if case_in.status is not None:
        _set_status(db, case, case_in.status, current_user)
    _audit(db, current_user.id, "update_case", "case", case.id,
           f"Updated case {case.case_number}")
    db.commit()
    return evidence_service.get_case(db, case.id)


# ---------------------------------------------------------------------------
# Administrator review of submissions
# ---------------------------------------------------------------------------


def _set_status(db: Session, case: models.Case, new_status: str,
                actor: models.User) -> None:
    if new_status not in schemas.CASE_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f'Invalid status "{new_status}". Valid: {", ".join(schemas.CASE_STATUSES)}',
        )
    old = case.status
    case.status = new_status
    _audit(db, actor.id, "case_status", "case", case.id,
           f"Status of {case.case_number}: {old} -> {new_status}")


@router.post("/{case_id}/review", response_model=schemas.CaseOut)
def review_case(case_id: int, data: schemas.CaseReviewIn,
                db: Session = Depends(get_db),
                current_user: models.User = Depends(require_admin)):
    """Accept (with a unique case number), reject, or request more information."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if case.status not in schemas.REVIEW_QUEUE_STATUSES:
        raise HTTPException(
            status_code=409,
            detail=f'Case {case.case_number} is not awaiting review (status: {case.status}).',
        )

    action = (data.action or "").strip().lower()
    note = (data.note or "").strip() or None
    if action not in ("accept", "reject", "request_info"):
        raise HTTPException(
            status_code=400, detail="action must be accept, reject or request_info"
        )
    if action == "request_info" and not note:
        raise HTTPException(
            status_code=400,
            detail="Tell the investigator what additional information is required.",
        )

    if action == "accept":
        number = (data.case_number or "").strip()
        if not number:
            raise HTTPException(
                status_code=400,
                detail="A unique case number is required to accept a case.",
            )
        clash = (
            db.query(models.Case)
            .filter(models.Case.case_number == number, models.Case.id != case.id)
            .first()
        )
        if clash:
            raise HTTPException(
                status_code=409,
                detail=f'Case number "{number}" already exists. Please use a unique case number.',
            )
        case.case_number = number[:100]
        case.status = "accepted"
        outcome = f"accepted as {number}"
    elif action == "reject":
        case.status = "rejected"
        outcome = "rejected"
    else:
        case.status = "additional_info_required"
        outcome = "returned for additional information"

    case.reviewed_by = current_user.id
    case.reviewed_at = _now()
    case.review_note = note

    _audit(db, current_user.id, "review_case", "case", case.id,
           f"Submission {case.submission_ref or case.case_number} {outcome}"
           + (f" — {note}" if note else ""))
    notify_mod.notify(
        db, [case.owner_id], case.id, "review",
        f"Case {case.case_number}: your submission was {outcome}.",
    )
    db.commit()
    return evidence_service.get_case(db, case.id)


@router.post("/{case_id}/respond", response_model=schemas.CaseOut)
def respond_to_review(
    case_id: int,
    data: schemas.CaseRespondIn,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Submitting investigator answers an Admin request for more information."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if case.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the submitting investigator may respond")
    if case.status != "additional_info_required":
        raise HTTPException(
            status_code=409,
            detail=f"No additional information is being sought (status: {case.status}).",
        )
    case.response_note = data.response_note.strip()
    case.responded_at = _now()
    case.status = "pending_review"
    _audit(db, current_user.id, "submission_response", "case", case.id,
           f"Additional information provided for {case.case_number}")
    notify_mod.notify(
        db, notify_mod.admin_ids(db), case.id, "review",
        f"Case {case.case_number}: investigator provided the requested information.",
    )
    db.commit()
    return evidence_service.get_case(db, case.id)


# ---------------------------------------------------------------------------
# Administrator status / assignment / sharing
# ---------------------------------------------------------------------------


@router.post("/{case_id}/status", response_model=schemas.CaseOut)
def set_case_status(case_id: int, data: schemas.CaseStatusIn,
                    db: Session = Depends(get_db),
                    current_user: models.User = Depends(require_admin)):
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    _set_status(db, case, data.status, current_user)
    db.commit()
    return evidence_service.get_case(db, case.id)


@router.post("/{case_id}/assign", response_model=schemas.CaseOut)
def assign_case(case_id: int, data: schemas.CaseAssignIn,
                db: Session = Depends(get_db),
                current_user: models.User = Depends(require_admin)):
    """Administrator assigns (or unassigns) an Investigator to a case."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    if data.user_id is None:
        prev = case.assigned_to
        case.assigned_to = None
        _audit(db, current_user.id, "unassign_case", "case", case.id,
               f"Unassigned investigator #{prev} from {case.case_number}")
    else:
        target = db.query(models.User).filter(models.User.id == data.user_id).first()
        if not target or not target.is_active:
            raise HTTPException(status_code=404, detail="Investigator not found")
        if target.role != "investigator":
            raise HTTPException(status_code=400, detail="Cases can only be assigned to investigators")
        case.assigned_to = target.id
        _audit(db, current_user.id, "assign_case", "case", case.id,
               f"Assigned {target.username} to {case.case_number}")
        notify_mod.notify(
            db, [target.id], case.id, "share",
            f"You have been assigned case {case.case_number}: {case.title}",
        )
    db.commit()
    return evidence_service.get_case(db, case.id)


@router.post("/{case_id}/share", response_model=schemas.CaseOut)
def share_case(case_id: int, data: schemas.CaseShareIn,
               db: Session = Depends(get_db),
               current_user: models.User = Depends(require_admin)):
    """Explicitly grant a second Investigator access to a case (recorded)."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    target = db.query(models.User).filter(models.User.id == data.user_id).first()
    if not target or not target.is_active:
        raise HTTPException(status_code=404, detail="Investigator not found")
    if target.role != "investigator":
        raise HTTPException(status_code=400, detail="Access can only be shared with investigators")
    if target.id == case.owner_id:
        raise HTTPException(status_code=409, detail="That investigator already owns this case")
    if case.assigned_to == target.id:
        raise HTTPException(status_code=409, detail="That investigator is already assigned to this case")
    existing = (
        db.query(models.CaseAssignment)
        .filter(models.CaseAssignment.case_id == case.id,
                models.CaseAssignment.user_id == target.id)
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Access is already shared with that investigator")

    db.add(models.CaseAssignment(
        case_id=case.id, user_id=target.id, granted_by=current_user.id,
    ))
    _audit(db, current_user.id, "share_case", "case", case.id,
           f"Shared {case.case_number} with {target.username}")
    notify_mod.notify(
        db, [target.id], case.id, "share",
        f"Admin granted you access to case {case.case_number}: {case.title}",
    )
    db.commit()
    return evidence_service.get_case(db, case.id)


@router.delete("/{case_id}/share/{user_id}", response_model=schemas.CaseOut)
def unshare_case(case_id: int, user_id: int,
                 db: Session = Depends(get_db),
                 current_user: models.User = Depends(require_admin)):
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    row = (
        db.query(models.CaseAssignment)
        .filter(models.CaseAssignment.case_id == case.id,
                models.CaseAssignment.user_id == user_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="No such access grant")
    db.delete(row)
    _audit(db, current_user.id, "unshare_case", "case", case.id,
           f"Revoked access to {case.case_number} for user #{user_id}")
    db.commit()
    return evidence_service.get_case(db, case.id)
