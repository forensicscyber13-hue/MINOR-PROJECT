import os
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app import models, schemas
from app.services import evidence_service
from app.deps import get_current_user, ensure_case_access, require_admin
from app.utils import file_handler, doc_text
from app.config import settings

router = APIRouter(prefix="/evidence", tags=["evidence"])


async def _stage_upload(file: UploadFile) -> str:
    """Validate type + size, then stage the upload. Returns the staged path."""
    filename = file.filename or ""
    ext = os.path.splitext(filename)[1].lower()
    if not ext:
        raise HTTPException(status_code=400, detail="Uploaded file must have an extension")
    if ext not in settings.ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"File type {ext} not allowed")

    staging = os.path.join(settings.STORAGE_LOCAL_ROOT, "uploads")
    file_handler.ensure_dir(staging)
    staged_path = os.path.join(staging, file_handler.safe_filename(filename))
    limit = settings.MAX_UPLOAD_MB * 1024 * 1024
    size = 0
    try:
        with open(staged_path, "wb") as buffer:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > limit:
                    raise HTTPException(
                        status_code=400,
                        detail=f"File exceeds the {settings.MAX_UPLOAD_MB} MB upload limit",
                    )
                buffer.write(chunk)
    except HTTPException:
        if os.path.exists(staged_path):
            os.remove(staged_path)
        raise
    return staged_path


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
    ensure_case_access(db, current_user, case)

    staged_path = await _stage_upload(file)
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
    ensure_case_access(db, current_user, case)
    return evidence_service.list_evidence(db, case_id)


@router.post("/{case_id}/correlate")
def correlate_evidence(case_id: int, db: Session = Depends(get_db),
                       current_user: models.User = Depends(require_admin)):
    """EvidenceFusion engine action — Administrator only."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    results = evidence_service.run_correlation(db, case_id)
    return {"correlations_created": len(results)}


@router.get("/{case_id}/correlations", response_model=List[schemas.CorrelationOut])
def list_correlations(case_id: int, db: Session = Depends(get_db),
                      current_user: models.User = Depends(require_admin)):
    """Return verified correlations (hash matches) recorded for a case.

    EvidenceFusion engine output — Administrator only."""
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return (
        db.query(models.Correlation)
        .filter(models.Correlation.case_id == case_id)
        .order_by(models.Correlation.id)
        .all()
    )


@router.get("/{evidence_id}/content")
def read_evidence_content(
    evidence_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Extract and structure the contents of one exhibit.

    The stored file is opened read-only; the exhibit itself is never modified.
    Returns the extracted text, the parsed forensic case study (when the
    document follows that structure) and a relationship graph derived from it.
    """
    ev = evidence_service.get_evidence(db, evidence_id)
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence not found")

    case = evidence_service.get_case(db, ev.case_id)
    ensure_case_access(db, current_user, case,
                       not_found="Case not found")

    path = ev.storage_path or ""
    if not os.path.isfile(path):
        # Fall back to the conventional evidence root layout.
        candidate = os.path.join(settings.EVIDENCE_ROOT, str(ev.case_id), ev.stored_filename)
        if os.path.isfile(candidate):
            path = candidate
        else:
            raise HTTPException(
                status_code=410,
                detail=(
                    "The stored working copy is no longer present in evidence "
                    "storage. The record and its hashes remain available."
                ),
            )

    result = doc_text.analyse(path)

    return {
        "evidence_id": ev.id,
        "case_id": ev.case_id,
        "original_filename": ev.original_filename,
        "stored_filename": ev.stored_filename,
        "file_size": ev.file_size,
        "mime_type": ev.mime_type,
        "sha256": ev.sha256,
        "sha512": ev.sha512,
        "uploaded_at": ev.uploaded_at.isoformat() if ev.uploaded_at else None,
        "case_number": case.case_number,
        "case_title": case.title,
        **result,
    }
