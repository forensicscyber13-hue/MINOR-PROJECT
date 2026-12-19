from datetime import datetime, timedelta, timezone
from sqlalchemy import (
    Column, Integer, String, DateTime, Text, ForeignKey, Boolean, Float,
)
from sqlalchemy.orm import relationship
from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    username = Column(String(100), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    # Two roles only: admin | investigator; the startup migration normalizes
    # any other role value to investigator.
    role = Column(String(50), nullable=False, default="investigator")
    is_active = Column(Boolean, default=True)
    is_verified = Column(Boolean, default=False)  # email verification
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # Business details
    company_name = Column(String(255), nullable=True)
    job_title = Column(String(255), nullable=True)
    phone = Column(String(50), nullable=True)

    cases = relationship("Case", back_populates="owner", foreign_keys="Case.owner_id")
    evidence_items = relationship("Evidence", back_populates="upload_user")
    audit_logs = relationship("AuditLog", back_populates="user")
    api_keys = relationship("UserAPIKey", back_populates="user")
    data_deletion_requests = relationship(
        "DataDeletionRequest",
        back_populates="user",
        foreign_keys="DataDeletionRequest.user_id",
    )
    preferences = relationship("UserPreferences", back_populates="user", uselist=False)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    token = Column(String(255), unique=True, index=True, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    used = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    user = relationship("User")


class EmailVerificationToken(Base):
    __tablename__ = "email_verification_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    token = Column(String(255), unique=True, index=True, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    used = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    user = relationship("User")


class UserAPIKey(Base):
    __tablename__ = "user_api_keys"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String(255), nullable=False)  # friendly name for the key
    key_prefix = Column(String(20), nullable=False, index=True)  # first 8 chars for display
    key_hash = Column(String(255), nullable=False)  # hashed full key
    is_active = Column(Boolean, default=True)
    last_used_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    expires_at = Column(DateTime, nullable=True)  # optional expiration

    user = relationship("User", back_populates="api_keys")


class UserPreferences(Base):
    __tablename__ = "user_preferences"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, unique=True)
    theme = Column(String(50), default="forensic-dark")  # forensic-dark | ocean-deep | forest-guardian | midnight-violet
    language = Column(String(10), default="en")
    email_notifications = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="preferences")


class DataDeletionRequest(Base):
    __tablename__ = "data_deletion_requests"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    reason = Column(Text, nullable=True)
    status = Column(String(50), default="pending")  # pending | approved | completed | rejected
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    processed_at = Column(DateTime, nullable=True)
    processed_by = Column(Integer, ForeignKey("users.id"), nullable=True)

    user = relationship("User", back_populates="data_deletion_requests", foreign_keys=[user_id])
    processed_by_user = relationship("User", foreign_keys=[processed_by])


class Case(Base):
    __tablename__ = "cases"

    id = Column(Integer, primary_key=True, index=True)
    case_number = Column(String(100), unique=True, index=True, nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    # Lifecycle: submitted | pending_review | accepted | rejected |
    # additional_info_required | under_examination | report_in_progress |
    # report_ready | feedback_submitted | closed   (legacy: open | archived)
    status = Column(String(50), default="pending_review")
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # ---- Submission workflow (Investigator -> Admin review) ----
    # Unique submission reference generated when the investigator submits;
    # preserved for the life of the case even after a case number is assigned.
    submission_ref = Column(String(100), unique=True, index=True, nullable=True)
    nature_of_investigation = Column(String(255), nullable=True)  # Nature / type
    investigation_request = Column(Text, nullable=True)           # What to examine
    case_details = Column(Text, nullable=True)                    # Relevant details
    remarks = Column(Text, nullable=True)                         # Additional remarks
    submitted_at = Column(DateTime, nullable=True)

    # ---- Admin review ----
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    review_note = Column(Text, nullable=True)      # accept / reject / request-info note
    response_note = Column(Text, nullable=True)    # investigator's additional-info reply
    responded_at = Column(DateTime, nullable=True)

    # ---- Assignment ----
    assigned_to = Column(Integer, ForeignKey("users.id"), nullable=True)

    owner = relationship("User", foreign_keys=[owner_id], back_populates="cases")
    reviewer = relationship("User", foreign_keys=[reviewed_by])
    assigned_investigator = relationship("User", foreign_keys=[assigned_to])
    evidence_items = relationship("Evidence", back_populates="case")
    events = relationship("Event", back_populates="case")
    assignments = relationship(
        "CaseAssignment", back_populates="case", cascade="all, delete-orphan"
    )
    reports = relationship(
        "InvestigationReport", back_populates="case", cascade="all, delete-orphan"
    )
    analysis_runs = relationship(
        "AnalysisRun", back_populates="case", cascade="all, delete-orphan"
    )
    feedback = relationship(
        "InvestigatorFeedback", back_populates="case", cascade="all, delete-orphan"
    )
    notifications = relationship(
        "CaseNotification", back_populates="case", cascade="all, delete-orphan"
    )

    # ---- Read-only helpers for API serialization (relationships eager-loaded
    # by the routers, so these never hit a closed session) ----
    @property
    def owner_username(self) -> str | None:
        return self.owner.username if self.owner else None

    @property
    def assigned_username(self) -> str | None:
        return self.assigned_investigator.username if self.assigned_investigator else None

    @property
    def reviewer_username(self) -> str | None:
        return self.reviewer.username if self.reviewer else None

    @property
    def shared_with_ids(self) -> list[int]:
        """Extra investigators with an ACTIVE grant (the primary assignee is
        reported through assigned_to, not as a share)."""
        return [
            a.user_id
            for a in (self.assignments or [])
            if a.status == "active" and a.user_id != self.assigned_to
        ]


class CaseAssignment(Base):
    """The one and only way an Investigator gains access to a case.

    Assignment-only access model: submitting a case grants NO access — the
    case stays visible to the Administrator alone until the Administrator
    explicitly assigns it. Every row records the case, the investigator, the
    Administrator who granted it, the grant timestamp, the status
    (active | revoked) and the granted permissions. Rows are never deleted:
    revocation flips the status and stamps who/when, so the record and the
    audit trail survive while access stops immediately."""

    __tablename__ = "case_assignments"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    # Administrator who granted (or renewed) this assignment
    assigned_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    assigned_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    # Only "active" rows grant any access at all
    status = Column(String(20), nullable=False, default="active", index=True)
    # Recorded scope of the grant (enforcement is all-or-nothing per case)
    permissions = Column(String(100), nullable=False, default="full")
    revoked_at = Column(DateTime, nullable=True)
    revoked_by = Column(Integer, ForeignKey("users.id"), nullable=True)

    case = relationship("Case", back_populates="assignments")
    user = relationship("User", foreign_keys=[user_id])
    assigner = relationship("User", foreign_keys=[assigned_by])
    revoker = relationship("User", foreign_keys=[revoked_by])


class AssignmentEvent(Base):
    """Structured history of every Administrator permission action.

    One append-only row per action: WHICH Administrator did WHAT to WHICH
    investigator's access on WHICH case, and when. Actions: `assigned`
    (case assigned), `granted` (access granted via share), `revoked`
    (access revoked), `transferred` (case moved between investigators),
    `modified` (existing grant renewed/confirmed). Rows are never updated
    or deleted — this is the complete assignment history the Administrator
    reviews, independent of the (also preserved) audit log."""

    __tablename__ = "assignment_events"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"), nullable=False, index=True)
    # Investigator whose access was affected by the action
    investigator_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    # Administrator who performed the action
    admin_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    # assigned | granted | revoked | transferred | modified
    action = Column(String(30), nullable=False, index=True)
    note = Column(String(500), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)

    case = relationship("Case")
    investigator = relationship("User", foreign_keys=[investigator_id])
    admin = relationship("User", foreign_keys=[admin_id])


class InvestigationReport(Base):
    """Final analysed report: Administrator upload OR system-generated draft.

    Two kinds share one table so case/report listings, version history and
    feedback always see a single, consistent report stream:
      * kind="upload"   — a file the Administrator uploaded (released on
        upload, exactly the historical behaviour).
      * kind="generated" — a 15-section forensic report built from the
        case's SAVED analysis outputs. Generated reports walk the explicit
        workflow draft -> pending_approval -> approved -> released
        (or -> rejected, back to draft).

    Immutable once stored: each new version is a new row, stored files are
    never overwritten in place, and only case-authorized parties can read a
    RELEASED report. `sections_json` keeps the generated report content in
    the database, so reports survive restarts independently of any file."""

    __tablename__ = "investigation_reports"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"), nullable=False, index=True)
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String(255), nullable=False)
    notes = Column(Text, nullable=True)
    version = Column(Integer, default=1)
    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=False)
    storage_path = Column(String(512), nullable=False)
    file_size = Column(Integer, nullable=False)
    mime_type = Column(String(100), nullable=True)
    sha256 = Column(String(64), nullable=True, index=True)
    sha512 = Column(String(128), nullable=True, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    # ---- Report workflow (15-section generated reports) ----
    # upload | generated  (NULL on legacy rows -> backfilled at boot)
    kind = Column(String(20), nullable=True, default="upload", index=True)
    # draft | pending_approval | approved | released | rejected
    # (NULL on legacy rows -> backfilled to "released" at boot)
    status = Column(String(30), nullable=True, default="released", index=True)
    # Structured 15-section content (JSON) for generated reports
    sections_json = Column(Text, nullable=True)
    generated_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    generated_at = Column(DateTime, nullable=True)
    approved_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    approved_at = Column(DateTime, nullable=True)
    released_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    released_at = Column(DateTime, nullable=True)
    # Administrator's verification note (approval) or rejection reason
    approval_note = Column(Text, nullable=True)
    # How often the draft was regenerated before approval
    regeneration_count = Column(Integer, default=0)

    case = relationship("Case", back_populates="reports")
    uploader = relationship("User", foreign_keys=[uploaded_by])
    generator = relationship("User", foreign_keys=[generated_by])
    approver = relationship("User", foreign_keys=[approved_by])
    releaser = relationship("User", foreign_keys=[released_by])

    @property
    def case_number(self) -> str | None:
        return self.case.case_number if self.case else None

    @property
    def case_title(self) -> str | None:
        return self.case.title if self.case else None

    @property
    def uploader_username(self) -> str | None:
        return self.uploader.username if self.uploader else None

    @property
    def owner_username(self) -> str | None:
        return self.case.owner.username if self.case and self.case.owner else None

    @property
    def generated_by_username(self) -> str | None:
        return self.generator.username if self.generator else None

    @property
    def approved_by_username(self) -> str | None:
        return self.approver.username if self.approver else None

    @property
    def released_by_username(self) -> str | None:
        return self.releaser.username if self.releaser else None


class InvestigatorFeedback(Base):
    """Feedback submitted by the investigator about a final report.

    Stored completely separately from the report and the evidence: writing
    feedback can never modify either."""

    __tablename__ = "investigator_feedback"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"), nullable=False, index=True)
    report_id = Column(Integer, ForeignKey("investigation_reports.id"), nullable=True)
    investigator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    category = Column(String(100), nullable=False)
    description = Column(Text, nullable=False)
    remarks = Column(Text, nullable=True)
    # Admin response to this feedback (revised reports are separate uploads)
    response = Column(Text, nullable=True)
    responded_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    responded_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    case = relationship("Case", back_populates="feedback")
    report = relationship("InvestigationReport")
    investigator = relationship("User", foreign_keys=[investigator_id])
    responder = relationship("User", foreign_keys=[responded_by])

    @property
    def case_number(self) -> str | None:
        return self.case.case_number if self.case else None

    @property
    def case_title(self) -> str | None:
        return self.case.title if self.case else None

    @property
    def investigator_username(self) -> str | None:
        return self.investigator.username if self.investigator else None


class CaseNotification(Base):
    """In-app notification (submission received, report ready, review outcome)."""

    __tablename__ = "case_notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"), nullable=True, index=True)
    kind = Column(String(50), nullable=False)  # submission | review | report | feedback | share
    message = Column(String(500), nullable=False)
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    user = relationship("User")
    case = relationship("Case", back_populates="notifications")

    @property
    def case_number(self) -> str | None:
        return self.case.case_number if self.case else None


class Evidence(Base):
    __tablename__ = "evidence"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"), nullable=False)
    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=False)
    storage_path = Column(String(512), nullable=False)
    file_size = Column(Integer, nullable=False)
    mime_type = Column(String(100), nullable=True)

    # Cryptographic integrity (computed on original, never modified)
    sha256 = Column(String(64), nullable=True, index=True)
    sha512 = Column(String(128), nullable=True, index=True)

    # Metadata
    metadata_json = Column(Text, nullable=True)  # JSON string of extracted metadata
    extracted_at = Column(DateTime, nullable=True)

    upload_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    uploaded_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    is_working_copy = Column(Boolean, default=True)

    case = relationship("Case", back_populates="evidence_items")
    upload_user = relationship("User", foreign_keys=[upload_user_id])
    correlations = relationship("Correlation", back_populates="evidence", foreign_keys="Correlation.evidence_id")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    action = Column(String(100), nullable=False)  # upload | verify | view | export | delete | login | password_change | account_delete
    resource_type = Column(String(50), nullable=True)
    resource_id = Column(Integer, nullable=True)
    details = Column(Text, nullable=True)
    ip_address = Column(String(45), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="audit_logs")


class Event(Base):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"), nullable=False)
    evidence_id = Column(Integer, ForeignKey("evidence.id"), nullable=True)
    timestamp = Column(DateTime, nullable=False, index=True)
    event_type = Column(String(100), nullable=False)  # file_access | network | process | login | etc.
    source = Column(String(255), nullable=True)
    description = Column(Text, nullable=True)
    mitre_technique = Column(String(50), nullable=True)  # e.g. T1059
    mitre_tactic = Column(String(100), nullable=True)    # e.g. Execution
    confidence = Column(Float, default=1.0)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    case = relationship("Case", back_populates="events")
    evidence = relationship("Evidence")


class Correlation(Base):
    __tablename__ = "correlations"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"), nullable=False)
    evidence_id = Column(Integer, ForeignKey("evidence.id"), nullable=False)
    related_evidence_id = Column(Integer, ForeignKey("evidence.id"), nullable=True)
    correlation_type = Column(String(100), nullable=False)  # hash_match | entity | keyword | timeline
    strength = Column(Float, default=0.0)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    case_rel = relationship("Case")
    evidence = relationship("Evidence", foreign_keys=[evidence_id])


class AnalysisRun(Base):
    """One persisted execution of a forensic module against a case.

    The three modules (evidence_fusion, anti_trace, threat_replay) compute
    their outputs when the Administrator runs them; the execution — its
    status, timings, summary, statistics and per-item results — is stored
    here so report generation reads SAVED outputs instead of recomputing
    or inventing anything. Statuses: `executed` (ran to completion),
    `failed` (error, message in `error`), `not_applicable` (module not
    relevant for this case — reason in `summary`). A case with no run for
    a module has simply not executed it; reports show "Not Executed"."""

    __tablename__ = "analysis_runs"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(Integer, ForeignKey("cases.id"), nullable=False, index=True)
    module = Column(String(40), nullable=False, index=True)  # evidence_fusion | anti_trace | threat_replay
    # "pending" exists only inside the running transaction (the row is
    # committed with executed|failed|not_applicable — see module_runner)
    status = Column(String(20), nullable=False, default="pending", index=True)
    summary = Column(Text, nullable=True)       # human-readable processing result
    stats_json = Column(Text, nullable=True)    # JSON counters (checked/matched/...)
    error = Column(Text, nullable=True)         # failure or not-applicable reason
    executed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    started_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    finished_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    case = relationship("Case", back_populates="analysis_runs")
    executor = relationship("User", foreign_keys=[executed_by])
    results = relationship(
        "AnalysisResult", back_populates="run",
        cascade="all, delete-orphan", order_by="AnalysisResult.id",
    )

    @property
    def executed_by_username(self) -> str | None:
        return self.executor.username if self.executor else None

    @property
    def stats(self) -> dict:
        import json as _json
        if not self.stats_json:
            return {}
        try:
            return _json.loads(self.stats_json)
        except Exception:
            return {}


class AnalysisResult(Base):
    """One per-item output row of an AnalysisRun (child of the execution).

    Each row traces a concrete finding back to the evidence item it came
    from (evidence_id when applicable): hash comparisons, correlation
    pairs, timeline events. `status` = ok | warn | fail | na so the report
    can distinguish confirmed results from mismatches and skips."""

    __tablename__ = "analysis_results"

    id = Column(Integer, primary_key=True, index=True)
    run_id = Column(Integer, ForeignKey("analysis_runs.id"), nullable=False, index=True)
    evidence_id = Column(Integer, ForeignKey("evidence.id"), nullable=True)
    label = Column(String(255), nullable=False)   # short item title
    detail = Column(Text, nullable=True)          # what was found
    status = Column(String(20), nullable=False, default="ok")  # ok | warn | fail | na
    data_json = Column(Text, nullable=True)       # structured payload (hashes, ...)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    run = relationship("AnalysisRun", back_populates="results")
    evidence = relationship("Evidence")

    @property
    def evidence_filename(self) -> str | None:
        return self.evidence.original_filename if self.evidence else None

    @property
    def data(self) -> dict:
        import json as _json
        if not self.data_json:
            return {}
        try:
            return _json.loads(self.data_json)
        except Exception:
            return {}