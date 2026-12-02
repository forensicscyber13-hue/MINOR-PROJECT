from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app import models, schemas
from app.deps import get_current_user, require_role

router = APIRouter(prefix="/audit", tags=["audit"])


@router.get("/", response_model=List[schemas.AuditLogOut])
def list_audit(db: Session = Depends(get_db),
               current_user: models.User = Depends(require_role(["admin", "investigator"]))):
    return db.query(models.AuditLog).order_by(models.AuditLog.created_at.desc()).limit(500).all()
