"""In-app notifications for the workflow (submission, review, report, feedback).

Each user sees only their own notifications; case context is exposed purely
as an identifier for navigation — access to the case itself is always
re-checked by the case routes.
"""
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("/", response_model=List[schemas.NotificationOut])
def list_notifications(db: Session = Depends(get_db),
                       current_user: models.User = Depends(get_current_user)):
    return (
        db.query(models.CaseNotification)
        .options(joinedload(models.CaseNotification.case))
        .filter(models.CaseNotification.user_id == current_user.id)
        .order_by(models.CaseNotification.created_at.desc())
        .limit(200)
        .all()
    )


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
