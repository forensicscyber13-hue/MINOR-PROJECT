from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app import models, schemas
from app.deps import require_admin

router = APIRouter(prefix="/audit", tags=["audit"])


@router.get("/", response_model=List[schemas.AuditLogOut])
def list_audit(db: Session = Depends(get_db),
               current_user: models.User = Depends(require_admin)):
    """Full chain-of-custody log — Administrator only.

    Investigators receive case-scoped outcomes (review decisions, report
    uploads) through their case pages and notifications instead; the
    complete audit trail is an Admin module."""
    return db.query(models.AuditLog).order_by(models.AuditLog.created_at.desc()).limit(500).all()
