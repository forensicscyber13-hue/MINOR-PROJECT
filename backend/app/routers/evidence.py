import shutil
import os
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app import models, schemas
from app.services import evidence_service
from app.deps import get_current_user
from app.utils import file_handler
from app.config import settings

router = APIRouter(prefix="/evidence", tags=["evidence"])


@router.post("/{case_id}/upload", response_model=schemas.EvidenceUploadResponse)
async def upload_evidence(
    case_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if current_user.role != "admin" and case.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized for this case")

    # Validate extension
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext and ext not in settings.ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"File type {ext} not allowed")

    # Stage the uploaded file (working copy) without touching original evidence
    staging = os.path.join(settings.STORAGE_LOCAL_ROOT, "uploads")
    file_handler.ensure_dir(staging)
    staged_path = os.path.join(staging, file_handler.safe_filename(file.filename or "upload"))
    with open(staged_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        evidence = evidence_service.ingest_evidence(db, case_id, staged_path, current_user.id)
    finally:
        # Clean up staging file after promoting to evidence storage
        if os.path.exists(staged_path):
            os.remove(staged_path)

    return {
        "evidence_id": evidence.id,
        "original_filename": evidence.original_filename,
        "sha256": evidence.sha256,
        "sha512": evidence.sha512,
        "message": "Evidence ingested as working copy. Original not modified.",
    }


@router.get("/{case_id}", response_model=List[schemas.EvidenceOut])
def list_evidence(case_id: int, db: Session = Depends(get_db),
                  current_user: models.User = Depends(get_current_user)):
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if current_user.role != "admin" and case.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized for this case")
    return evidence_service.list_evidence(db, case_id)


@router.post("/{case_id}/correlate")
def correlate_evidence(case_id: int, db: Session = Depends(get_db),
                       current_user: models.User = Depends(get_current_user)):
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if current_user.role != "admin" and case.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized for this case")
    results = evidence_service.run_correlation(db, case_id)
    return {"correlations_created": len(results)}


@router.get("/{case_id}/correlations", response_model=List[schemas.CorrelationOut])
def list_correlations(case_id: int, db: Session = Depends(get_db),
                      current_user: models.User = Depends(get_current_user)):
    """Return verified correlations (hash matches) recorded for a case."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if current_user.role != "admin" and case.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized for this case")
    return (
        db.query(models.Correlation)
        .filter(models.Correlation.case_id == case_id)
        .order_by(models.Correlation.id)
        .all()
    )
