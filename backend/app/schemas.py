from pydantic import BaseModel, EmailStr
from datetime import datetime
from typing import Optional, List, Dict, Any


# ---- Auth ----
class UserCreate(BaseModel):
    email: EmailStr
    username: str
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    id: int
    email: str
    username: str
    role: str
    is_active: bool

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str


# ---- Case ----
class CaseCreate(BaseModel):
    case_number: str
    title: str
    description: Optional[str] = None


class CaseUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None


class CaseOut(BaseModel):
    id: int
    case_number: str
    title: str
    description: Optional[str]
    status: str
    owner_id: int
    created_at: datetime

    class Config:
        from_attributes = True


# ---- Evidence ----
class EvidenceOut(BaseModel):
    id: int
    case_id: int
    original_filename: str
    stored_filename: str
    file_size: int
    mime_type: Optional[str]
    sha256: Optional[str]
    sha512: Optional[str]
    uploaded_at: datetime

    class Config:
        from_attributes = True


class EvidenceUploadResponse(BaseModel):
    evidence_id: int
    original_filename: str
    sha256: str
    sha512: str
    message: str


# ---- AntiTrace ----
class IntegrityVerifyOut(BaseModel):
    evidence_id: int
    original_filename: str
    stored_sha256: Optional[str]
    stored_sha512: Optional[str]
    computed_sha256: str
    computed_sha512: str
    integrity_valid: bool
    anomaly_detected: bool
    details: str


# ---- ThreatReplay ----
class EventCreate(BaseModel):
    case_id: int
    evidence_id: Optional[int] = None
    timestamp: datetime
    event_type: str
    source: Optional[str] = None
    description: Optional[str] = None
    mitre_technique: Optional[str] = None
    mitre_tactic: Optional[str] = None
    confidence: Optional[float] = 1.0


class EventOut(BaseModel):
    id: int
    case_id: int
    evidence_id: Optional[int]
    timestamp: datetime
    event_type: str
    source: Optional[str]
    description: Optional[str]
    mitre_technique: Optional[str]
    mitre_tactic: Optional[str]
    confidence: float

    class Config:
        from_attributes = True


class TimelineOut(BaseModel):
    case_id: int
    total_events: int
    events: List[EventOut]


# ---- EvidenceFusion / Correlation ----
class CorrelationOut(BaseModel):
    id: int
    evidence_id: int
    related_evidence_id: Optional[int]
    correlation_type: str
    strength: float
    details: Optional[str]

    class Config:
        from_attributes = True


# ---- AI Investigation ----
class InvestigationSummaryOut(BaseModel):
    case_id: int
    summary: str
    ai_generated: bool
    verified_findings: List[str]
    references: List[Dict[str, Any]]

    class Config:
        from_attributes = True


# ---- Audit ----
class AuditLogOut(BaseModel):
    id: int
    user_id: Optional[int]
    action: str
    resource_type: Optional[str]
    resource_id: Optional[int]
    details: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True
