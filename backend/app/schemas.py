import re
from datetime import datetime
from typing import Annotated, Optional, List, Dict, Any

from pydantic import AfterValidator, BaseModel, Field


def _validate_email(value: str) -> str:
    """Like EmailStr, but also accepts internal / reserved domains.

    The seeded demo account is admin@evidencefusion.local — pydantic's
    EmailStr (email-validator) rejects `.local` as a special-use name,
    which made the password-reset form 422 for the app's own account.
    """
    value = (value or "").strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[A-Za-z0-9-]{2,}", value):
        raise ValueError("value is not a valid email address")
    return value


LocalEmail = Annotated[str, AfterValidator(_validate_email)]


# ---- Auth ----


class UserCreate(BaseModel):
    email: LocalEmail
    username: str = Field(min_length=3, max_length=100)
    password: str = Field(min_length=8, max_length=128)


class UserLogin(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    id: int
    email: str
    username: str
    role: str
    is_active: bool
    is_verified: bool
    company_name: Optional[str] = None
    job_title: Optional[str] = None
    phone: Optional[str] = None

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str


# ---- Password Reset ----


class PasswordResetRequest(BaseModel):
    email: LocalEmail


class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)


# ---- Email Verification ----


class EmailVerify(BaseModel):
    token: str


class ResendVerification(BaseModel):
    email: LocalEmail


# ---- Case ----


class CaseCreate(BaseModel):
    case_number: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=255)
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


# ---- User API Keys ----


class APIKeyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    expires_in_days: Optional[int] = Field(default=None, gt=0)


class APIKeyOut(BaseModel):
    id: int
    name: str
    key_prefix: str
    is_active: bool
    last_used_at: Optional[datetime]
    created_at: datetime
    expires_at: Optional[datetime]

    class Config:
        from_attributes = True


class APIKeyResponse(BaseModel):
    """Returned only once on creation - contains the full key"""
    id: int
    key: str
    key_prefix: str
    name: str


# ---- User Preferences ----


class UserPreferencesUpdate(BaseModel):
    theme: Optional[str] = None
    language: Optional[str] = None
    email_notifications: Optional[bool] = None


class UserPreferencesOut(BaseModel):
    id: int
    theme: str
    language: str
    email_notifications: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# ---- Data Deletion Request ----


class DataDeletionRequestCreate(BaseModel):
    reason: Optional[str] = None


class DataDeletionRequestOut(BaseModel):
    id: int
    reason: Optional[str]
    status: str
    created_at: datetime
    processed_at: Optional[datetime]

    class Config:
        from_attributes = True


# ---- User Profile ----


class UserProfileUpdate(BaseModel):
    company_name: Optional[str] = None
    job_title: Optional[str] = None
    phone: Optional[str] = None


# ---- Change Password ----


class ChangePassword(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)