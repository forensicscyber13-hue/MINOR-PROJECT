"""Assignment & Access Management routes (Administrator only).

Two roles, one rule: ONLY the Administrator grants or revokes case access.

* GET  /assignments/history -> the COMPLETE assignment history: every
  grant, renewal, revocation and transfer with the Administrator id, the
  investigator id, the case id, the action and the timestamp. Append-only
  (rows are never updated or deleted).
* POST /assignments/transfer -> move an existing access grant from one
  investigator to another in one atomic action (revoke + grant), recorded
  as a `transferred` history event and an audit entry.

Both endpoints require the Administrator role — an Investigator calling
either receives 403. Case-scoped grant/revoke stay on /cases/{id}/assign,
/cases/{id}/share and DELETE /cases/{id}/share/{user_id} (also Admin-only).
"""
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app import models, schemas
from app.deps import require_admin
from app.services import evidence_service
from app import notify as notify_mod
from app.routers.cases import (
    _active_assignment,
    _audit,
    _event,
    _grant,
    _revoke,
)

router = APIRouter(prefix="/assignments", tags=["assignments"])


@router.get("/history", response_model=List[schemas.AssignmentEventOut])
def assignment_history(
    case_id: Optional[int] = None,
    investigator_id: Optional[int] = None,
    limit: int = 500,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Complete assignment history — Administrator only.

    Every permission action ever performed (case assigned, access granted,
    access revoked, case transferred, assignment modified) with the
    Administrator id, investigator id, case id, timestamp and action.
    Optional filters narrow by case or investigator."""
    q = db.query(models.AssignmentEvent)
    if case_id is not None:
        q = q.filter(models.AssignmentEvent.case_id == case_id)
    if investigator_id is not None:
        q = q.filter(models.AssignmentEvent.investigator_id == investigator_id)
    events = (
        q.order_by(models.AssignmentEvent.created_at.desc(),
                   models.AssignmentEvent.id.desc())
        .limit(max(1, min(limit, 1000)))
        .all()
    )
    out = []
    for e in events:
        out.append(schemas.AssignmentEventOut(
            id=e.id,
            case_id=e.case_id,
            case_number=e.case.case_number if e.case else f"#{e.case_id}",
            investigator_id=e.investigator_id,
            investigator_username=e.investigator.username if e.investigator else f"#{e.investigator_id}",
            admin_id=e.admin_id,
            admin_username=e.admin.username if e.admin else f"#{e.admin_id}",
            action=e.action,
            note=e.note,
            created_at=e.created_at,
        ))
    return out


@router.post("/transfer", response_model=schemas.CaseOut)
def transfer_access(
    data: schemas.CaseTransferIn,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Transfer a case access grant between investigators (Admin-only).

    The losing investigator is blocked immediately; the gaining
    investigator receives access through the same single-source-of-truth
    assignment row. Recorded as history events (revoked + transferred),
    an audit entry and notifications to both parties."""
    case = evidence_service.get_case(db, data.case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if data.from_user_id == data.to_user_id:
        raise HTTPException(status_code=400, detail="Choose two different investigators")

    src = db.query(models.User).filter(models.User.id == data.from_user_id).first()
    dst = db.query(models.User).filter(models.User.id == data.to_user_id).first()
    if not src or not src.is_active or not dst or not dst.is_active:
        raise HTTPException(status_code=404, detail="Investigator not found")
    if src.role != "investigator" or dst.role != "investigator":
        raise HTTPException(status_code=400, detail="Transfers apply to investigators only")

    src_row = _active_assignment(db, case.id, src.id)
    if not src_row:
        raise HTTPException(status_code=404, detail="That investigator has no access to transfer")
    if _active_assignment(db, case.id, dst.id):
        raise HTTPException(status_code=409, detail="The target investigator already has access")

    # Atomic: revoke + grant + events + audit + notifications commit together.
    _revoke(db, src_row, current_user.id)
    _grant(db, case, dst.id, current_user.id)
    if case.assigned_to == src.id:
        case.assigned_to = dst.id
    _event(db, case.id, src.id, current_user.id, "revoked",
           f"transferred to {dst.username}")
    _event(db, case.id, dst.id, current_user.id, "transferred",
           f"transferred from {src.username}")
    _audit(db, current_user.id, "transfer_case", "case", case.id,
           f"Transferred {case.case_number} from {src.username} to {dst.username}")
    notify_mod.notify(
        db, [src.id], case.id, "revocation",
        f"Your access to case {case.case_number} was transferred to another investigator by the Administrator.",
    )
    notify_mod.notify(
        db, [dst.id], case.id, "share",
        f"You have been granted access to case {case.case_number}: {case.title}",
    )
    db.commit()
    return evidence_service.get_case(db, case.id)
