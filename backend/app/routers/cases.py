"""Case lifecycle routes: submission, admin review, status, assignment, sharing.

Authorization model (assignment-only, server-enforced)
------------------------------------------------------
* POST /cases/             -> Administrator only (direct case creation).
* POST /cases/submit       -> Investigator only (submission for review).
* GET  /cases/submissions/mine -> the submitter's OWN tracking view: status
                              and review dialogue only, never case data.
* Everything case-scoped   -> ensure_case_access(): Administrator, or an
                              Investigator holding an ACTIVE assignment row
                              the Administrator created for that exact case
                              and that exact user. Submitting or owning a
                              case grants NO access until it is assigned;
                              revocation blocks every path immediately.
* Review/status/assign/share endpoints are Administrator-only.
A case id or case number is never an authorization token.
"""
import os
import secrets
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session, joinedload, selectinload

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
# Assignment records (the ONLY source of investigator case access)
# ---------------------------------------------------------------------------


def _active_assignment(db: Session, case_id: int, user_id: int) -> models.CaseAssignment | None:
    return (
        db.query(models.CaseAssignment)
        .filter(
            models.CaseAssignment.case_id == case_id,
            models.CaseAssignment.user_id == user_id,
            models.CaseAssignment.status == "active",
        )
        .first()
    )


def _grant(db: Session, case: models.Case, user_id: int, admin_id: int) -> models.CaseAssignment:
    """Create (or renew) the active assignment row for one investigator.

    One active row per (case, user): a revoked row is renewed in place so
    the historical record of the earlier revocation is preserved."""
    row = (
        db.query(models.CaseAssignment)
        .filter(
            models.CaseAssignment.case_id == case.id,
            models.CaseAssignment.user_id == user_id,
        )
        .order_by(models.CaseAssignment.id.desc())
        .first()
    )
    if row is None:
        row = models.CaseAssignment(case_id=case.id, user_id=user_id, assigned_by=admin_id)
        db.add(row)
    row.assigned_by = admin_id
    row.assigned_at = _now()
    row.status = "active"
    row.permissions = "full"
    row.revoked_at = None
    row.revoked_by = None
    return row


def _revoke(db: Session, row: models.CaseAssignment, admin_id: int) -> None:
    """Revoke without deleting: the record (and audit trail) survives."""
    row.status = "revoked"
    row.revoked_at = _now()
    row.revoked_by = admin_id


def _event(db: Session, case_id: int, investigator_id: int, admin_id: int,
           action: str, note: str | None = None) -> None:
    """Append one row to the structured assignment history (staged only —
    callers commit once so the event and the change are atomic)."""
    db.add(models.AssignmentEvent(
        case_id=case_id, investigator_id=investigator_id,
        admin_id=admin_id, action=action, note=note,
    ))


def _tracking(case: models.Case, user: models.User) -> schemas.SubmissionTrackingOut:
    """Minimal tracking view of the caller's own submission (no case data)."""
    active = [a for a in (case.assignments or []) if a.status == "active"]
    return schemas.SubmissionTrackingOut(
        id=case.id,
        submission_ref=case.submission_ref,
        case_number=case.case_number,
        title=case.title,
        status=case.status,
        submitted_at=case.submitted_at,
        created_at=case.created_at,
        review_note=case.review_note,
        reviewed_at=case.reviewed_at,
        response_note=case.response_note,
        responded_at=case.responded_at,
        assigned=bool(active),
        assigned_to_me=case.assigned_to == user.id,
    )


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


@router.get("/submissions/mine", response_model=List[schemas.SubmissionTrackingOut])
def list_my_submissions(db: Session = Depends(get_db),
                        current_user: models.User = Depends(get_current_user)):
    """The caller's OWN submissions — a tracking view, not case access.

    Open to any authenticated user but filtered to owner_id == caller, so it
    exposes no description, evidence, reports, feedback, other cases or
    other users — and it never lets them open the case itself."""
    rows = (
        db.query(models.Case)
        .options(selectinload(models.Case.assignments))
        .filter(models.Case.owner_id == current_user.id)
        .order_by(models.Case.submitted_at.desc(), models.Case.id.desc())
        .all()
    )
    return [_tracking(c, current_user) for c in rows]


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


@router.get("/{case_id}/detail", response_model=schemas.CaseDetailOut)
def get_case_detail(case_id: int, db: Session = Depends(get_db),
                    current_user: models.User = Depends(get_current_user)):
    """Case detail page aggregate: info + evidence + latest analysis runs +
    every report version + feedback + merged activity, in one request.

    Role filtering is applied server-side: an Investigator sees the case
    only through an ACTIVE assignment, and only RELEASED reports — drafts
    and pending versions never leave the Administrator."""
    from app.services import module_runner

    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    ensure_case_access(db, current_user, case)
    is_admin = current_user.role == "admin"

    evidence_rows = (
        db.query(models.Evidence)
        .filter(models.Evidence.case_id == case_id)
        .order_by(models.Evidence.id)
        .all()
    )
    ev_ids = [e.id for e in evidence_rows]

    run_rows = (
        db.query(models.AnalysisRun)
        .options(joinedload(models.AnalysisRun.executor),
                 selectinload(models.AnalysisRun.results)
                 .joinedload(models.AnalysisResult.evidence))
        .filter(models.AnalysisRun.case_id == case_id)
        .order_by(models.AnalysisRun.id.desc())
        .all()
    )
    latest: dict[str, models.AnalysisRun] = {}
    for run in run_rows:
        if run.module not in latest:
            latest[run.module] = run
    analyses = [latest[m] for m in module_runner.MODULES if m in latest]

    report_rows = (
        db.query(models.InvestigationReport)
        .options(joinedload(models.InvestigationReport.case)
                 .joinedload(models.Case.owner),
                 joinedload(models.InvestigationReport.uploader))
        .filter(models.InvestigationReport.case_id == case_id)
        .order_by(models.InvestigationReport.version.desc())
        .all()
    )
    if not is_admin:
        report_rows = [r for r in report_rows
                       if (r.status or "released") == "released"]
    report_ids = [r.id for r in
                  db.query(models.InvestigationReport.id)
                  .filter(models.InvestigationReport.case_id == case_id).all()]

    feedback_rows = (
        db.query(models.InvestigatorFeedback)
        .options(joinedload(models.InvestigatorFeedback.investigator))
        .filter(models.InvestigatorFeedback.case_id == case_id)
        .order_by(models.InvestigatorFeedback.created_at.desc())
        .all()
    )

    activity = _build_activity(db, case, ev_ids, report_ids,
                               [r.id for r in run_rows], feedback_rows)

    counts = {
        "evidence": len(evidence_rows),
        "analyses": len(analyses),
        "reports": len(report_rows),
        "feedback": len(feedback_rows),
        "events": _count(db, models.Event, models.Event.case_id == case_id),
        "activity": len(activity),
    }
    return schemas.CaseDetailOut(
        case=case,
        evidence=evidence_rows,
        analyses=analyses,
        reports=report_rows,
        feedback=feedback_rows,
        activity=activity,
        counts=counts,
        report_status=case.report_status,
        analysis_status=case.analysis_status,
    )


def _count(db, model, *filters) -> int:
    from sqlalchemy import func
    q = db.query(func.count(model.id))
    for f in filters:
        q = q.filter(f)
    return q.scalar() or 0


def _build_activity(db, case, ev_ids, report_ids, run_ids, feedback_rows):
    """Merged newest-first activity feed from real records only."""
    from datetime import datetime, timezone

    def _aware(ts):
        if ts is None:
            return None
        if ts.tzinfo is None:
            return ts.replace(tzinfo=timezone.utc)
        return ts

    entries = []

    # Explicit OR over the resource kinds that belong to this case
    from sqlalchemy import or_
    conds = [(models.AuditLog.resource_type == "case")
             & (models.AuditLog.resource_id == case.id)]
    if ev_ids:
        conds.append((models.AuditLog.resource_type == "evidence")
                     & (models.AuditLog.resource_id.in_(ev_ids)))
    if report_ids:
        conds.append((models.AuditLog.resource_type == "report")
                     & (models.AuditLog.resource_id.in_(report_ids)))
    if run_ids:
        conds.append((models.AuditLog.resource_type == "analysis")
                     & (models.AuditLog.resource_id.in_(run_ids)))
    audits = (
        db.query(models.AuditLog)
        .filter(or_(*conds))
        .order_by(models.AuditLog.created_at.desc())
        .limit(120)
        .all()
    )
    user_ids = {a.user_id for a in audits if a.user_id}
    users = {u.id: u.username for u in
             db.query(models.User).filter(models.User.id.in_(user_ids or {0})).all()}

    for a in audits:
        at = _aware(a.created_at)
        if at:
            entries.append(schemas.CaseActivityOut(
                at=at, kind="audit", action=a.action,
                actor=users.get(a.user_id), detail=a.details))

    for ae in (db.query(models.AssignmentEvent)
               .options(joinedload(models.AssignmentEvent.investigator),
                        joinedload(models.AssignmentEvent.admin))
               .filter(models.AssignmentEvent.case_id == case.id)
               .order_by(models.AssignmentEvent.created_at.desc())
               .limit(60).all()):
        at = _aware(ae.created_at)
        if at:
            entries.append(schemas.CaseActivityOut(
                at=at, kind="assignment", action=ae.action,
                actor=ae.admin.username if ae.admin else None,
                detail=(f"Access '{ae.action}' for "
                        f"{ae.investigator.username if ae.investigator else 'investigator'}"
                        + (f" — {ae.note}" if ae.note else ""))))

    for run in (db.query(models.AnalysisRun)
                .filter(models.AnalysisRun.case_id == case.id)
                .order_by(models.AnalysisRun.id.desc()).limit(40).all()):
        at = _aware(run.finished_at or run.started_at)
        if at:
            entries.append(schemas.CaseActivityOut(
                at=at, kind="analysis", action=f"module_{run.status}",
                actor=run.executor.username if run.executor else None,
                detail=f"{run.module} {'ran' if run.status == 'executed' else run.status}"
                       + (f" — {run.summary}" if run.summary else "")))

    for fb in feedback_rows:
        at = _aware(fb.created_at)
        if at:
            entries.append(schemas.CaseActivityOut(
                at=at, kind="feedback", action="submit_feedback",
                actor=fb.investigator.username if fb.investigator else None,
                detail=f"Feedback filed: {fb.category}"))
        if fb.responded_at:
            entries.append(schemas.CaseActivityOut(
                at=_aware(fb.responded_at), kind="feedback",
                action="respond_feedback", actor=None,
                detail="Administrator responded to feedback"))

    entries.sort(key=lambda e: e.at, reverse=True)
    return entries[:50]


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


@router.post("/{case_id}/respond", response_model=schemas.SubmissionTrackingOut)
def respond_to_review(
    case_id: int,
    data: schemas.CaseRespondIn,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Submitting investigator answers an Admin request for more information.

    Owner-gated submission dialogue (pre-assignment): it accepts the reply
    and returns the tracking view only — no case data, evidence or report
    information leaves this endpoint."""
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
    fresh = evidence_service.get_case(db, case.id)
    return _tracking(fresh, current_user)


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
    """Administrator assigns (or unassigns) an Investigator to a case.

    This is the only way an investigator gains case access. The assignment
    record stores the case, the investigator, this Administrator, the grant
    timestamp, the active status and the granted permissions; unassigning
    revokes the record (it is never deleted) and blocks access immediately."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    if data.user_id is None:
        prev = case.assigned_to
        if prev:
            row = _active_assignment(db, case.id, prev)
            if row:
                _revoke(db, row, current_user.id)
                _event(db, case.id, prev, current_user.id, "revoked",
                       "assignment cleared")
            case.assigned_to = None
            _audit(db, current_user.id, "unassign_case", "case", case.id,
                   f"Revoked assignment of {case.case_number} (investigator #{prev})")
            notify_mod.notify(
                db, [prev], case.id, "revocation",
                f"Your assignment to case {case.case_number} was revoked by the Administrator.",
            )
    else:
        target = db.query(models.User).filter(models.User.id == data.user_id).first()
        if not target or not target.is_active:
            raise HTTPException(status_code=404, detail="Investigator not found")
        if target.role != "investigator":
            raise HTTPException(status_code=400, detail="Cases can only be assigned to investigators")
        prev_id = case.assigned_to
        already_primary = prev_id == target.id
        if prev_id and prev_id != target.id:
            # Re-assignment: the previous primary loses access at once.
            prev_row = _active_assignment(db, case.id, prev_id)
            if prev_row:
                _revoke(db, prev_row, current_user.id)
                _event(db, case.id, prev_id, current_user.id, "revoked",
                       f"reassigned to {target.username}")
            _audit(db, current_user.id, "unassign_case", "case", case.id,
                   f"Reassigned {case.case_number}: revoked investigator #{prev_id}")
            notify_mod.notify(
                db, [prev_id], case.id, "revocation",
                f"Your assignment to case {case.case_number} was revoked (reassigned).",
            )
        _grant(db, case, target.id, current_user.id)
        case.assigned_to = target.id
        _event(db, case.id, target.id, current_user.id,
               "modified" if already_primary else "assigned",
               "assignment renewed" if already_primary else "primary assignment granted")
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
    """Explicitly grant a second Investigator access to a case (recorded).

    Same assignment record as /assign: who granted it, when, status active.
    The submitting investigator is never a share target — they gain access
    only through an explicit /assign approval."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    target = db.query(models.User).filter(models.User.id == data.user_id).first()
    if not target or not target.is_active:
        raise HTTPException(status_code=404, detail="Investigator not found")
    if target.role != "investigator":
        raise HTTPException(status_code=400, detail="Access can only be shared with investigators")
    if target.id == case.owner_id:
        raise HTTPException(
            status_code=409,
            detail="The submitting investigator gains access through assignment, not sharing",
        )
    if case.assigned_to == target.id:
        raise HTTPException(status_code=409, detail="That investigator is already assigned to this case")
    if _active_assignment(db, case.id, target.id):
        raise HTTPException(status_code=409, detail="Access is already shared with that investigator")

    _grant(db, case, target.id, current_user.id)
    _event(db, case.id, target.id, current_user.id, "granted",
           "access shared by Administrator")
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
    """Revoke an investigator's access grant — recorded, never deleted.

    The assignment row flips to revoked (with who/when) and every access
    path for that user closes immediately; audit entries and any feedback
    they filed are preserved."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    row = _active_assignment(db, case.id, user_id)
    if not row:
        raise HTTPException(status_code=404, detail="No such access grant")
    _revoke(db, row, current_user.id)
    _event(db, case.id, user_id, current_user.id, "revoked", "access revoked")
    if case.assigned_to == user_id:
        case.assigned_to = None
    _audit(db, current_user.id, "unshare_case", "case", case.id,
           f"Revoked access to {case.case_number} for user #{user_id}")
    notify_mod.notify(
        db, [user_id], case.id, "revocation",
        f"Your access to case {case.case_number} was revoked by the Administrator.",
    )
    db.commit()
    return evidence_service.get_case(db, case.id)
