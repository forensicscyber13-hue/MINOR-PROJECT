import json
from pathlib import Path
from datetime import datetime
from sqlalchemy.orm import Session, joinedload, selectinload
from app import models, schemas
from app.utils import file_handler, metadata_extractor, hash_utils
from app.config import settings


def create_case(db: Session, case_in: schemas.CaseCreate, owner_id: int,
                status: str | None = None) -> models.Case:
    case = models.Case(
        case_number=case_in.case_number,
        title=case_in.title,
        description=case_in.description,
        owner_id=owner_id,
        **({"status": status} if status else {}),
    )
    db.add(case)
    db.commit()
    db.refresh(case)
    _audit(db, user_id=owner_id, action="create_case",
           resource_type="case", resource_id=case.id,
           details=f"Created case {case.case_number}")
    return case


def get_case(db: Session, case_id: int) -> models.Case | None:
    """Single case with the relationships the API serializers touch."""
    case = (
        db.query(models.Case)
        .options(
            joinedload(models.Case.owner),
            joinedload(models.Case.assigned_investigator),
            joinedload(models.Case.reviewer),
            selectinload(models.Case.assignments),
        )
        .filter(models.Case.id == case_id)
        .first()
    )
    if case is not None:
        attach_aggregates(db, [case])
    return case


def list_cases(db: Session, user) -> list[models.Case]:
    """All cases for an Administrator; ONLY actively assigned cases otherwise.

    Ownership grants nothing: a submitted case stays invisible to everyone
    but the Administrator until an assignment is created."""
    q = db.query(models.Case).options(
        joinedload(models.Case.owner),
        joinedload(models.Case.assigned_investigator),
        joinedload(models.Case.reviewer),
        selectinload(models.Case.assignments),
    )
    if user.role == "admin":
        cases = q.all()
    else:
        assigned_case_ids = (
            db.query(models.CaseAssignment.case_id)
            .filter(
                models.CaseAssignment.user_id == user.id,
                models.CaseAssignment.status == "active",
            )
            .subquery()
        )
        cases = q.filter(models.Case.id.in_(assigned_case_ids)).all()
    attach_aggregates(db, cases)
    return cases


def attach_aggregates(db: Session, cases: list[models.Case]) -> list[models.Case]:
    """Fill evidence_count / report_status / analysis_status / latest version.

    Four bulk queries for the whole list (never one per case) so the case
    table and dashboard stay fast. Report status mirrors
    report_builder.report_workflow_status(); analysis status mirrors
    module_runner.case_analysis_status()."""
    if not cases:
        return cases
    from sqlalchemy import func

    ids = [c.id for c in cases]

    ev_counts = dict(
        db.query(models.Evidence.case_id, func.count(models.Evidence.id))
        .filter(models.Evidence.case_id.in_(ids))
        .group_by(models.Evidence.case_id)
        .all()
    )

    rep_rows = (
        db.query(models.InvestigationReport.case_id,
                 models.InvestigationReport.version,
                 models.InvestigationReport.status)
        .filter(models.InvestigationReport.case_id.in_(ids))
        .order_by(models.InvestigationReport.version.asc())
        .all()
    )
    reps_by_case: dict[int, list] = {}
    for case_id, version, status in rep_rows:
        reps_by_case.setdefault(case_id, []).append(
            (version, (status or "released")))

    run_rows = (
        db.query(models.AnalysisRun.case_id, models.AnalysisRun.module,
                 models.AnalysisRun.status)
        .filter(models.AnalysisRun.case_id.in_(ids))
        .order_by(models.AnalysisRun.id.desc())
        .all()
    )
    latest_runs: dict[int, dict[str, str]] = {}
    for case_id, module, status in run_rows:   # descending ids: first wins
        latest_runs.setdefault(case_id, {}).setdefault(module, status)

    for c in cases:
        c.evidence_count = ev_counts.get(c.id, 0)

        reps = reps_by_case.get(c.id) or []
        if not reps:
            c.report_status = "not_generated"
            c.latest_report_version = 0
        else:
            latest_version, latest_status = reps[-1]
            c.latest_report_version = latest_version
            if latest_status == "released":
                c.report_status = "released"
            elif any(s == "released" for _, s in reps[:-1]):
                c.report_status = "revised"
            else:
                c.report_status = latest_status

        statuses = list(latest_runs.get(c.id, {}).values())
        if not statuses:
            c.analysis_status = "not_run"
        elif "failed" in statuses:
            c.analysis_status = "failed"
        elif len(statuses) == 3 and all(s == "executed" for s in statuses):
            c.analysis_status = "executed"
        else:
            c.analysis_status = "partial"
    return cases


def ingest_evidence(
    db: Session,
    case_id: int,
    staged_path: str,
    upload_user_id: int,
) -> models.Evidence:
    """Store an uploaded file as a forensic working copy. Original evidence is never modified."""
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise ValueError("Case not found")

    result = file_handler.promote_to_evidence(
        staged_path, settings.EVIDENCE_ROOT, case_id
    )

    # Extract metadata (safe, no binary execution)
    meta = metadata_extractor.extract_metadata(result["stored_path"])
    anomalies = metadata_extractor.detect_anomalies(meta)

    evidence = models.Evidence(
        case_id=case_id,
        original_filename=file_handler.safe_filename(Path(staged_path).name),
        stored_filename=result["stored_filename"],
        storage_path=result["stored_path"],
        file_size=result["file_size"],
        mime_type=result["mime_type"],
        sha256=result["sha256"],
        sha512=result["sha512"],
        metadata_json=json.dumps({**meta, "anomalies": anomalies}),
        extracted_at=datetime.utcnow(),
        upload_user_id=upload_user_id,
    )
    db.add(evidence)
    db.commit()
    db.refresh(evidence)

    _audit(
        db, user_id=upload_user_id, action="upload",
        resource_type="evidence", resource_id=evidence.id,
        details=f"Ingested evidence {evidence.original_filename} (sha256={evidence.sha256})",
    )
    return evidence


def list_evidence(db: Session, case_id: int) -> list[models.Evidence]:
    return db.query(models.Evidence).filter(models.Evidence.case_id == case_id).all()


def get_evidence(db: Session, evidence_id: int) -> models.Evidence | None:
    return db.query(models.Evidence).filter(models.Evidence.id == evidence_id).first()


def add_correlation(
    db: Session,
    case_id: int,
    evidence_id: int,
    correlation_type: str,
    strength: float,
    details: str | None = None,
    related_evidence_id: int | None = None,
) -> models.Correlation:
    corr = models.Correlation(
        case_id=case_id,
        evidence_id=evidence_id,
        related_evidence_id=related_evidence_id,
        correlation_type=correlation_type,
        strength=strength,
        details=details,
    )
    db.add(corr)
    db.commit()
    db.refresh(corr)
    return corr


def run_correlation(db: Session, case_id: int):
    """Auto-correlate evidence within a case by hash match and metadata.

    Idempotent: an identical pair already stored for this case is skipped,
    so re-running the engine never appends duplicate correlation rows."""
    evidence_items = db.query(models.Evidence).filter(models.Evidence.case_id == case_id).all()
    results = []
    by_sha256 = {}
    for ev in evidence_items:
        if ev.sha256:
            by_sha256.setdefault(ev.sha256, []).append(ev.id)
    for sha, ids in by_sha256.items():
        if len(ids) > 1:
            for i in range(len(ids)):
                for j in range(i + 1, len(ids)):
                    exists = (
                        db.query(models.Correlation)
                        .filter(
                            models.Correlation.case_id == case_id,
                            models.Correlation.evidence_id == ids[i],
                            models.Correlation.related_evidence_id == ids[j],
                            models.Correlation.correlation_type == "hash_match",
                        )
                        .first()
                    )
                    if exists is not None:
                        continue
                    results.append(add_correlation(
                        db, case_id, ids[i], "hash_match", 1.0,
                        details=f"Identical SHA-256 ({sha}) with evidence id {ids[j]}",
                        related_evidence_id=ids[j],
                    ))
    return results


def _audit(db: Session, user_id: int, action: str, resource_type: str | None = None,
           resource_id: int | None = None, details: str | None = None):
    log = models.AuditLog(
        user_id=user_id, action=action, resource_type=resource_type,
        resource_id=resource_id, details=details,
    )
    db.add(log)
    db.commit()
