from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app import models, schemas
from app.services import threat_replay_service
from app.deps import require_admin

router = APIRouter(prefix="/threat-replay", tags=["threat-replay"])


# ThreatReplay is one of the three forensic examination engines: only the
# Administrator reconstructs timelines while examining a case.


@router.post("/events", response_model=schemas.EventOut)
def add_event(event_in: schemas.EventCreate, db: Session = Depends(get_db),
              current_user: models.User = Depends(require_admin)):
    case = db.query(models.Case).filter(models.Case.id == event_in.case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return threat_replay_service.add_event(db, event_in)


@router.get("/case/{case_id}/timeline")
def get_timeline(case_id: int, db: Session = Depends(get_db),
                 current_user: models.User = Depends(require_admin)):
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return threat_replay_service.get_timeline(db, case_id)


@router.get("/case/{case_id}/mitre")
def get_mitre(case_id: int, db: Session = Depends(get_db),
              current_user: models.User = Depends(require_admin)):
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    return threat_replay_service.get_mitre_mapping(db, case_id)
