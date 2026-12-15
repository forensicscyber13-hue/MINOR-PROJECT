from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app import models, schemas
from app.services import anti_trace_service
from app.deps import require_admin

router = APIRouter(prefix="/anti-trace", tags=["anti-trace"])


# AntiTrace is one of the three forensic examination engines: the
# Administrator runs integrity verification while examining a case.
# Investigators receive the results through the final report.


@router.get("/{evidence_id}/verify", response_model=schemas.IntegrityVerifyOut)
def verify_integrity(evidence_id: int, db: Session = Depends(get_db),
                     current_user: models.User = Depends(require_admin)):
    ev = db.query(models.Evidence).filter(models.Evidence.id == evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence not found")
    result = anti_trace_service.verify_integrity(db, evidence_id)
    return result


@router.get("/case/{case_id}/verify-all")
def verify_case_integrity(case_id: int, db: Session = Depends(get_db),
                          current_user: models.User = Depends(require_admin)):
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    results = anti_trace_service.run_anti_trace_on_case(db, case_id)
    return {"case_id": case_id, "results": results}
