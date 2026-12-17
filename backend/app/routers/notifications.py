"""In-app notifications for the workflow (submission, review, report, feedback).

Each user sees only their own notifications, re-filtered by CURRENT case
access: once the Administrator revokes an assignment, case notifications for
that case disappear from the investigator's list (their own submissions,
admin-visible rows and the revocation notice itself remain — the revocation
notice is how they learn access ended). Case context is exposed purely as
an identifier for navigation — access to the case itself is always
re-checked by the case routes.
"""
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user, can_access_case

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("/", response_model=List[schemas.NotificationOut])
def list_notifications(db: Session = Depends(get_db),
                       current_user: models.User = Depends(get_current_user)):
    rows = (
        db.query(models.CaseNotification)
        .options(joinedload(models.CaseNotification.case))
        .filter(models.CaseNotification.user_id == current_user.id)
        .order_by(models.CaseNotification.created_at.desc())
        .limit(400)
        .all()
    )
    visible: List[models.CaseNotification] = []
    for n in rows:
        if n.case_id is None or current_user.role == "admin":
            visible.append(n)
            continue
        # The submitter keeps updates on their OWN submission (the tracking
        # view exposes the same information).
        if n.case and n.case.owner_id == current_user.id:
            visible.append(n)
            continue
        # The revocation/transfer notice itself must survive — it is how
        # the investigator learns their access ended.
        if n.kind == "revocation":
            visible.append(n)
            continue
        # Everything else requires a CURRENT active assignment.
        if n.case and can_access_case(db, current_user, n.case):
            visible.append(n)
    return visible[:200]


@router.post("/{notification_id}/read", response_model=schemas.NotificationOut)
def mark_read(notification_id: int, db: Session = Depends(get_db),
              current_user: models.User = Depends(get_current_user)):
    note = (
        db.query(models.CaseNotification)
        .options(joinedload(models.CaseNotification.case))
        .filter(models.CaseNotification.id == notification_id,
                models.CaseNotification.user_id == current_user.id)
        .first()
    )
    if not note:
        raise HTTPException(status_code=404, detail="Notification not found")
    note.is_read = True
    db.commit()
    fresh = (
        db.query(models.CaseNotification)
        .options(joinedload(models.CaseNotification.case))
        .filter(models.CaseNotification.id == notification_id)
        .first()
    )
    return fresh


@router.post("/read-all")
def mark_all_read(db: Session = Depends(get_db),
                  current_user: models.User = Depends(get_current_user)):
    db.query(models.CaseNotification).filter(
        models.CaseNotification.user_id == current_user.id,
        models.CaseNotification.is_read.is_(False),
    ).update({models.CaseNotification.is_read: True})
    db.commit()
    return {"detail": "All notifications marked as read."}
