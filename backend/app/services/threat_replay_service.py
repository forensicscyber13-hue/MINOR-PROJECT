from sqlalchemy.orm import Session
from app import models, schemas
from datetime import datetime


MITRE_MAP = {
    "T1059": ("Command and Scripting Interpreter", "Execution"),
    "T1071": ("Application Layer Protocol", "Command and Control"),
    "T1041": ("Exfiltration Over C2 Channel", "Exfiltration"),
    "T1003": ("OS Credential Dumping", "Credential Access"),
    "T1021": ("Remote Services", "Lateral Movement"),
    "T1055": ("Process Injection", "Defense Evasion"),
    "T1083": ("File and Directory Discovery", "Discovery"),
    "T1046": ("Network Service Scanning", "Discovery"),
    "T1190": ("Exploit Public-Facing Application", "Initial Access"),
    "T1566": ("Phishing", "Initial Access"),
    "T1486": ("Data Encrypted for Impact", "Impact"),
    "T1490": ("Inhibit System Recovery", "Impact"),
}


def add_event(db: Session, event_in: schemas.EventCreate) -> models.Event:
    tactic = None
    technique_name = None
    if event_in.mitre_technique and event_in.mitre_technique in MITRE_MAP:
        technique_name, tactic = MITRE_MAP[event_in.mitre_technique]

    event = models.Event(
        case_id=event_in.case_id,
        evidence_id=event_in.evidence_id,
        timestamp=event_in.timestamp,
        event_type=event_in.event_type,
        source=event_in.source,
        description=event_in.description,
        mitre_technique=event_in.mitre_technique,
        mitre_tactic=tactic or event_in.mitre_tactic,
        confidence=event_in.confidence,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def get_timeline(db: Session, case_id: int) -> dict:
    events = (
        db.query(models.Event)
        .filter(models.Event.case_id == case_id)
        .order_by(models.Event.timestamp.asc())
        .all()
    )
    return {
        "case_id": case_id,
        "total_events": len(events),
        "events": events,
    }


def get_mitre_mapping(db: Session, case_id: int) -> dict:
    events = (
        db.query(models.Event)
        .filter(models.Event.case_id == case_id)
        .filter(models.Event.mitre_technique.isnot(None))
        .all()
    )
    mapping = {}
    for ev in events:
        tech = ev.mitre_technique
        if tech not in mapping:
            name, tactic = MITRE_MAP.get(tech, ("Unknown", "Unknown"))
            mapping[tech] = {
                "technique": tech,
                "technique_name": name,
                "tactic": tactic,
                "events": [],
            }
        mapping[tech]["events"].append({
            "id": ev.id,
            "timestamp": ev.timestamp.isoformat(),
            "description": ev.description,
            "confidence": ev.confidence,
        })
    return {"case_id": case_id, "techniques": mapping}
