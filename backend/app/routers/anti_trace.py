from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app import models, schemas
from app.services import anti_trace_service
from app.deps import get_current_user

router = APIRouter(prefix="/anti-trace", tags=["anti-trace"])


@router.get("/{evidence_id}/verify", response_model=schemas.IntegrityVerifyOut)
def verify_integrity(evidence_id: int, db: Session = Depends(get_db),
                     current_user: models.User = Depends(get_current_user)):
    ev = db.query(models.Evidence).filter(models.Evidence.id == evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence not found")
    case = db.query(models.Case).filter(models.Case.id == ev.case_id).first()
    if current_user.role != "admin" and case.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    result = anti_trace_service.verify_integrity(db, evidence_id)
    return result


@router.get("/case/{case_id}/verify-all")
def verify_case_integrity(case_id: int, db: Session = Depends(get_db),
                          current_user: models.User = Depends(get_current_user)):
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if current_user.role != "admin" and case.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    results = anti_trace_service.run_anti_trace_on_case(db, case_id)
    return {"case_id": case_id, "results": results}
