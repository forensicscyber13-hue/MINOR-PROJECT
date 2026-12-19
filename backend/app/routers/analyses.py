"""Persisted forensic module executions (AnalysisRun + AnalysisResult).

POST .../analyses/{module}  -> Administrator runs a module; the execution
                               and every per-item result are stored against
                               the Case ID so reports read SAVED outputs.
GET  .../analyses           -> the latest run per module (case-authorized
                               parties: Administrator or assigned
                               Investigator) — read-only, never re-runs.
GET  /analyses/{run_id}     -> one run with all of its results.

Running engines stays Administrator-only (same policy as the engine
pages); READING saved results follows case access, because the case
detail page must show the analysis section to an assigned Investigator
and an id is never an authorization token.
"""
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload, selectinload

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user, require_admin, ensure_case_access
from app.services import evidence_service, module_runner

router = APIRouter(tags=["analyses"])

_RUN_OPTIONS = (
    joinedload(models.AnalysisRun.executor),
    selectinload(models.AnalysisRun.results)
    .joinedload(models.AnalysisResult.evidence),
)


def _get_case_or_404(db: Session, case_id: int) -> models.Case:
    case = evidence_service.get_case(db, case_id)
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return case


@router.post("/cases/{case_id}/analyses/{module}", response_model=schemas.AnalysisRunOut)
def run_analysis(
    case_id: int,
    module: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Execute one forensic module now and persist its results."""
    case = _get_case_or_404(db, case_id)
    try:
        run = module_runner.run_module(db, case, module, current_user)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    db.add(models.AuditLog(
        user_id=current_user.id, action="run_analysis",
        resource_type="analysis", resource_id=run.id,
        details=(f"{module_runner.MODULE_LABELS[module]} ran on {case.case_number}: "
                 f"{run.status}"
                 + (f" — {run.summary}" if run.summary else "")),
    ))
    db.commit()

    fresh = (
        db.query(models.AnalysisRun)
        .options(*_RUN_OPTIONS)
        .filter(models.AnalysisRun.id == run.id)
        .first()
    )
    return fresh


@router.get("/cases/{case_id}/analyses", response_model=List[schemas.AnalysisRunOut])
def list_case_analyses(
    case_id: int,
    history: bool = Query(default=False,
                          description="Include every past run, not just the latest per module"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Saved executions for a case. Default: the latest run per module."""
    case = _get_case_or_404(db, case_id)
    ensure_case_access(db, current_user, case)

    rows = (
        db.query(models.AnalysisRun)
        .options(*_RUN_OPTIONS)
        .filter(models.AnalysisRun.case_id == case_id)
        .order_by(models.AnalysisRun.id.desc())
        .all()
    )
    if history:
        return rows

    latest: dict[str, models.AnalysisRun] = {}
    for run in rows:  # descending ids -> first seen per module wins
        if run.module not in latest:
            latest[run.module] = run
    # Stable order: the three module names in report order
    return [latest[m] for m in module_runner.MODULES if m in latest]


@router.get("/analyses/{run_id}", response_model=schemas.AnalysisRunOut)
def get_analysis_run(
    run_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    run = (
        db.query(models.AnalysisRun)
        .options(*_RUN_OPTIONS)
        .filter(models.AnalysisRun.id == run_id)
        .first()
    )
    if not run:
        raise HTTPException(status_code=404, detail="Analysis run not found")
    ensure_case_access(db, current_user, run.case)
    return run
