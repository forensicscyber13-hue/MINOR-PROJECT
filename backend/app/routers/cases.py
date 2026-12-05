from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app import models, schemas
from app.services import evidence_service
from app.deps import get_current_user, require_role

router = APIRouter(prefix="/cases", tags=["cases"])


@router.post("/", response_model=schemas.CaseOut)
def create_case(case_in: schemas.CaseCreate, db: Session = Depends(get_db),
                current_user: models.User = Depends(get_current_user)):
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
    return evidence_service.create_case(db, case_in, current_user.id)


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
    if current_user.role != "admin" and case.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized for this case")
    return case
