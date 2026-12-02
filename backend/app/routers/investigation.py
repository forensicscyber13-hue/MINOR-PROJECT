from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app import models
from app.services import ai_service, evidence_service, anti_trace_service, threat_replay_service
from app.deps import get_current_user
from app.schemas import InvestigationSummaryOut

router = APIRouter(prefix="/investigation", tags=["investigation"])


@router.get("/case/{case_id}/summary", response_model=InvestigationSummaryOut)
def investigation_summary(case_id: int, db: Session = Depends(get_db),
                          current_user: models.User = Depends(get_current_user)):
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if current_user.role != "admin" and case.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    # Gather verified findings (NOT AI-generated)
    verified_findings = []
    evidence_items = evidence_service.list_evidence(db, case_id)
    for ev in evidence_items:
        verified_findings.append(
            f"Evidence {ev.id}: {ev.original_filename} (SHA-256 {ev.sha256})"
        )
    integrity = anti_trace_service.run_anti_trace_on_case(db, case_id)
    for r in integrity:
        status = "VALID" if r["integrity_valid"] else "INVALID"
        verified_findings.append(f"Integrity {r['original_filename']}: {status}")

    timeline = threat_replay_service.get_timeline(db, case_id)
    verified_findings.append(f"Timeline events: {timeline['total_events']}")

    references = [
        {"id": ev.id, "filename": ev.original_filename, "sha256": ev.sha256}
        for ev in evidence_items
    ]

    result = ai_service.generate_investigation_summary(case_id, verified_findings, references)
    return result
