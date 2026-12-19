"""Investigator feedback on final reports.

Feedback is stored in its own table and can never modify the original
evidence or the Administrator's report — there is no code path that writes
to a report or evidence row from this module. The Administrator answers
through a response field or by uploading a revised report (new version).
"""
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user, require_admin, ensure_case_access
from app.services import evidence_service
from app import notify as notify_mod

router = APIRouter(tags=["feedback"])


def _audit(db, user_id, action, resource_type, resource_id, details):
    db.add(models.AuditLog(
        user_id=user_id, action=action, resource_type=resource_type,
        resource_id=resource_id, details=details,
    ))


_FEEDBACK_OPTIONS = (
    joinedload(models.InvestigatorFeedback.case).joinedload(models.Case.owner),
    joinedload(models.InvestigatorFeedback.investigator),
    joinedload(models.InvestigatorFeedback.report),
)


@router.post("/cases/{case_id}/feedback", response_model=schemas.FeedbackOut)
def submit_feedback(
    case_id: int,
    data: schemas.FeedbackCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Case-authorized investigator files feedback about the final report."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if current_user.role == "admin":
        raise HTTPException(
            status_code=400,
            detail="Feedback is submitted by the investigator assigned to the case",
        )
    ensure_case_access(db, current_user, case)

    if case.status not in ("report_ready", "feedback_submitted"):
        raise HTTPException(
            status_code=409,
            detail=f"No final report is available for feedback (status: {case.status}).",
        )

    category = (data.category or "").strip()
    if category not in schemas.FEEDBACK_CATEGORIES:
        raise HTTPException(
            status_code=400,
            detail=f"Category must be one of: {', '.join(schemas.FEEDBACK_CATEGORIES)}",
        )

    report_id = data.report_id
    if report_id is not None:
        rep = db.query(models.InvestigationReport).filter(
            models.InvestigationReport.id == report_id,
            models.InvestigationReport.case_id == case.id,
        ).first()
        if not rep:
            raise HTTPException(status_code=404, detail="Report not found for this case")
        # Feedback only on a report the Administrator actually RELEASED —
        # drafts / pending-approval / approved-but-unreleased versions are
        # never open for feedback (uploaded files are released on upload).
        if (rep.status or "released") != "released":
            raise HTTPException(
                status_code=403,
                detail="Feedback is only accepted on reports released by the Administrator",
            )
        report_id = rep.id
    else:
        latest = (
            db.query(models.InvestigationReport)
            .filter(models.InvestigationReport.case_id == case.id)
            .order_by(models.InvestigationReport.version.desc())
            .first()
        )
        if not latest or (latest.status or "released") != "released":
            raise HTTPException(
                status_code=409,
                detail="No Administrator-released report is available for feedback",
            )
        report_id = latest.id

    fb = models.InvestigatorFeedback(
        case_id=case.id,
        report_id=report_id,
        investigator_id=current_user.id,
        category=category,
        description=data.description.strip(),
        remarks=(data.remarks or "").strip() or None,
    )
    db.add(fb)
    db.flush()

    if case.status == "report_ready":
        case.status = "feedback_submitted"
        _audit(db, current_user.id, "case_status", "case", case.id,
               f"Status of {case.case_number}: report_ready -> feedback_submitted")

    _audit(db, current_user.id, "submit_feedback", "feedback", fb.id,
           f"Feedback '{category}' on {case.case_number}: {data.description[:120]}")
    notify_mod.notify(
        db, notify_mod.admin_ids(db), case.id, "feedback",
        f"Investigator feedback received on case {case.case_number}: {category}.",
    )
    db.commit()

    fresh = (
        db.query(models.InvestigatorFeedback)
        .options(*_FEEDBACK_OPTIONS)
        .filter(models.InvestigatorFeedback.id == fb.id)
        .first()
    )
    return fresh


@router.get("/cases/{case_id}/feedback", response_model=List[schemas.FeedbackOut])
def list_case_feedback(case_id: int, db: Session = Depends(get_db),
                       current_user: models.User = Depends(get_current_user)):
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    ensure_case_access(db, current_user, case)
    return (
        db.query(models.InvestigatorFeedback)
        .options(*_FEEDBACK_OPTIONS)
        .filter(models.InvestigatorFeedback.case_id == case_id)
        .order_by(models.InvestigatorFeedback.created_at.desc())
        .all()
    )


@router.get("/feedback/", response_model=List[schemas.FeedbackOut])
def list_all_feedback(db: Session = Depends(get_db),
                      current_user: models.User = Depends(require_admin)):
    """Administrator: every feedback entry across all cases."""
    return (
        db.query(models.InvestigatorFeedback)
        .options(*_FEEDBACK_OPTIONS)
        .order_by(models.InvestigatorFeedback.created_at.desc())
        .all()
    )


@router.get("/feedback/mine", response_model=List[schemas.FeedbackOut])
def list_my_feedback(db: Session = Depends(get_db),
                     current_user: models.User = Depends(get_current_user)):
    """Investigator: feedback on cases they are ASSIGNED to.

    Ownership grants nothing — an unassigned submission contributes no
    feedback visibility, and a revoked assignment removes it at once."""
    if current_user.role == "admin":
        return list_all_feedback(db=db, current_user=current_user)
    assigned = (
        db.query(models.CaseAssignment.case_id)
        .filter(
            models.CaseAssignment.user_id == current_user.id,
            models.CaseAssignment.status == "active",
        )
        .subquery()
    )
    case_ids = (
        db.query(models.Case.id)
        .filter(models.Case.id.in_(assigned))
        .subquery()
    )
    return (
        db.query(models.InvestigatorFeedback)
        .options(*_FEEDBACK_OPTIONS)
        .filter(models.InvestigatorFeedback.case_id.in_(case_ids))
        .order_by(models.InvestigatorFeedback.created_at.desc())
        .all()
    )


@router.post("/feedback/{feedback_id}/respond", response_model=schemas.FeedbackOut)
def respond_feedback(
    feedback_id: int,
    data: schemas.FeedbackRespondIn,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Administrator answers a feedback entry (a revised report is a new upload)."""
    fb = (
        db.query(models.InvestigatorFeedback)
        .options(*_FEEDBACK_OPTIONS)
        .filter(models.InvestigatorFeedback.id == feedback_id)
        .first()
    )
    if not fb:
        raise HTTPException(status_code=404, detail="Feedback not found")

    fb.response = data.response.strip()
    fb.responded_by = current_user.id
    fb.responded_at = datetime.now(timezone.utc)

    _audit(db, current_user.id, "respond_feedback", "feedback", fb.id,
           f"Responded to feedback on {fb.case.case_number}")
    notify_mod.notify(
        db, [fb.investigator_id], fb.case_id, "feedback",
        f"Admin responded to your feedback on case {fb.case.case_number}.",
    )
    db.commit()

    fresh = (
        db.query(models.InvestigatorFeedback)
        .options(*_FEEDBACK_OPTIONS)
        .filter(models.InvestigatorFeedback.id == fb.id)
        .first()
    )
    return fresh
