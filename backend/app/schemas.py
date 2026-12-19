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

# Full lifecycle (see models.Case.status). Legacy values open/archived are
# migrated to "closed" at boot; they remain displayable but are never set.
CASE_STATUSES = [
    "submitted",
    "pending_review",
    "accepted",
    "rejected",
    "additional_info_required",
    "under_examination",
    "report_in_progress",
    "report_ready",
    "feedback_submitted",
    "closed",
]

# Statuses that sit in the Administrator's review queue.
REVIEW_QUEUE_STATUSES = ["submitted", "pending_review", "additional_info_required"]


class CaseCreate(BaseModel):
    """Administrator-created case (case number assigned up-front)."""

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
    # Submission workflow
    submission_ref: Optional[str] = None
    nature_of_investigation: Optional[str] = None
    investigation_request: Optional[str] = None
    case_details: Optional[str] = None
    remarks: Optional[str] = None
    submitted_at: Optional[datetime] = None
    # Review
    reviewed_by: Optional[int] = None
    reviewed_at: Optional[datetime] = None
    review_note: Optional[str] = None
    response_note: Optional[str] = None
    responded_at: Optional[datetime] = None
    # Assignment
    assigned_to: Optional[int] = None
    # Resolved names (eager-loaded by the routers)
    owner_username: Optional[str] = None
    assigned_username: Optional[str] = None
    reviewer_username: Optional[str] = None
    shared_with_ids: List[int] = []
    # Aggregates for the case table / dashboard (computed server-side)
    evidence_count: int = 0
    report_status: str = "not_generated"   # not_generated|draft|pending_approval|approved|released|rejected|revised
    analysis_status: str = "not_run"       # not_run|executed|partial|failed
    latest_report_version: int = 0

    class Config:
        from_attributes = True


class CaseReviewIn(BaseModel):
    """Administrator review decision on a submitted case."""

    action: str  # accept | reject | request_info
    case_number: Optional[str] = Field(default=None, max_length=100)  # required on accept
    note: Optional[str] = Field(default=None, max_length=4000)


class CaseStatusIn(BaseModel):
    status: str


class CaseAssignIn(BaseModel):
    user_id: Optional[int] = None  # null = unassign


class CaseShareIn(BaseModel):
    user_id: int


class CaseTransferIn(BaseModel):
    """Administrator moves an existing access grant from one investigator
    to another (revoke + grant in one atomic action)."""

    case_id: int
    from_user_id: int
    to_user_id: int


class AssignmentEventOut(BaseModel):
    """One entry of the complete assignment history (admin-only)."""

    id: int
    case_id: int
    case_number: str
    investigator_id: int
    investigator_username: str
    admin_id: int
    admin_username: str
    action: str  # assigned | granted | revoked | transferred | modified
    note: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class CaseRespondIn(BaseModel):
    """Investigator's reply when the admin requested additional information."""

    response_note: str = Field(min_length=1, max_length=4000)


class SubmissionTrackingOut(BaseModel):
    """The submitting investigator's tracking view of their OWN submission.

    Tracking fields only — never case content, evidence, reports, feedback,
    admin internal notes or who else is involved. `assigned` reports whether
    an active assignment exists (so the UI can explain why the case is not
    in "My Cases" yet) without exposing identities."""

    id: int
    submission_ref: Optional[str] = None
    case_number: str
    title: str
    status: str
    submitted_at: Optional[datetime] = None
    created_at: datetime
    # Submission dialogue (the review note is addressed to this submitter)
    review_note: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    response_note: Optional[str] = None
    responded_at: Optional[datetime] = None
    # Assignment state — booleans only, no user identities
    assigned: bool = False
    assigned_to_me: bool = False


class SubmissionOut(BaseModel):
    """Result of POST /cases/submit."""

    case: CaseOut
    evidence_uploaded: int = 0
    file_errors: List[str] = []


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


# ---- Investigation Reports (Admin -> Investigator) ----


class ReportOut(BaseModel):
    id: int
    case_id: int
    case_number: Optional[str] = None
    case_title: Optional[str] = None
    uploaded_by: int
    uploader_username: Optional[str] = None
    title: str
    notes: Optional[str]
    version: int
    original_filename: str
    file_size: int
    mime_type: Optional[str]
    sha256: Optional[str]
    sha512: Optional[str]
    created_at: datetime
    # For the "my reports" view: who the report belongs to
    owner_username: Optional[str] = None
    # Report workflow
    kind: str = "upload"                 # upload | generated
    status: str = "released"             # draft|pending_approval|approved|released|rejected
    generated_at: Optional[datetime] = None
    generated_by_username: Optional[str] = None
    approved_at: Optional[datetime] = None
    approved_by_username: Optional[str] = None
    released_at: Optional[datetime] = None
    released_by_username: Optional[str] = None
    approval_note: Optional[str] = None
    regeneration_count: int = 0

    class Config:
        from_attributes = True


class ReportSectionOut(BaseModel):
    """One numbered section of a generated 15-section report.

    `blocks` is an ordered list of typed blocks both the web preview and
    the PDF renderer understand: {type: kv|p|ul|table|note, ...} — so the
    preview shows exactly what the PDF contains."""

    id: int
    title: str
    blocks: List[Dict[str, Any]] = []


class ReportDetailOut(ReportOut):
    """Report metadata + the full section content (generated reports)."""

    sections: List[ReportSectionOut] = []


class ReportGenerateIn(BaseModel):
    """Generate (or regenerate) the 15-section draft report for a case."""

    title: Optional[str] = Field(default=None, max_length=255)
    notes: Optional[str] = Field(default=None, max_length=4000)


class ReportTransitionIn(BaseModel):
    """Admin note attached to a workflow transition (approval / rejection)."""

    note: Optional[str] = Field(default=None, max_length=4000)


# ---- Analysis runs (persisted module executions) ----


class AnalysisResultOut(BaseModel):
    id: int
    run_id: int
    evidence_id: Optional[int] = None
    evidence_filename: Optional[str] = None
    label: str
    detail: Optional[str] = None
    status: str = "ok"          # ok | warn | fail | na
    data: Dict[str, Any] = {}
    created_at: datetime

    class Config:
        from_attributes = True


class AnalysisRunOut(BaseModel):
    id: int
    case_id: int
    module: str                 # evidence_fusion | anti_trace | threat_replay
    status: str                 # executed | failed | not_applicable
    summary: Optional[str] = None
    stats: Dict[str, Any] = {}
    error: Optional[str] = None
    executed_by: Optional[int] = None
    executed_by_username: Optional[str] = None
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    created_at: datetime
    results: List[AnalysisResultOut] = []

    class Config:
        from_attributes = True


# ---- Dashboard statistics ----


class StatCounter(BaseModel):
    """One dashboard counter: key is stable, label is display text."""

    key: str
    label: str
    value: int


class DashboardStatsOut(BaseModel):
    """Exactly eight role-scoped counters, all computed from the database."""

    role: str
    counters: List[StatCounter] = []


# ---- Investigator Feedback ----

FEEDBACK_CATEGORIES = [
    "Report Content",
    "Missing Information",
    "Inconsistent Information",
    "Suggested Additional Examination",
    "Other",
]


class FeedbackCreate(BaseModel):
    category: str = Field(min_length=1, max_length=100)
    description: str = Field(min_length=1, max_length=8000)
    remarks: Optional[str] = Field(default=None, max_length=4000)
    report_id: Optional[int] = None


class FeedbackOut(BaseModel):
    id: int
    case_id: int
    case_number: Optional[str] = None
    case_title: Optional[str] = None
    report_id: Optional[int]
    investigator_id: int
    investigator_username: Optional[str] = None
    category: str
    description: str
    remarks: Optional[str]
    response: Optional[str]
    responded_at: Optional[datetime]
    created_at: datetime

    class Config:
        from_attributes = True


class FeedbackRespondIn(BaseModel):
    response: str = Field(min_length=1, max_length=8000)


# ---- Case detail aggregate ----


class CaseActivityOut(BaseModel):
    """One merged activity-feed entry (audit + assignment + analysis +
    report + feedback events, newest first)."""

    at: datetime
    kind: str                   # audit | assignment | analysis | report | feedback
    action: str
    actor: Optional[str] = None
    detail: Optional[str] = None


class CaseDetailOut(BaseModel):
    """Everything the case detail page needs in one request."""

    case: CaseOut
    evidence: List[EvidenceOut] = []
    analyses: List[AnalysisRunOut] = []      # latest run per module
    reports: List[ReportOut] = []            # every version (role-filtered)
    feedback: List[FeedbackOut] = []
    activity: List[CaseActivityOut] = []
    counts: Dict[str, int] = {}
    report_status: str = "not_generated"
    analysis_status: str = "not_run"


# ---- Notifications ----


class NotificationOut(BaseModel):
    id: int
    case_id: Optional[int]
    case_number: Optional[str] = None
    kind: str
    message: str
    is_read: bool
    created_at: datetime

    class Config:
        from_attributes = True


# ---- Admin user management ----


class UserManageIn(BaseModel):
    is_active: Optional[bool] = None
    role: Optional[str] = None  # admin | investigator


class AdminUserOut(BaseModel):
    id: int
    email: str
    username: str
    role: str
    is_active: bool
    is_verified: bool
    created_at: datetime
    cases_owned: int = 0

    class Config:
        from_attributes = True