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
    role = Column(String(50), nullable=False, default="viewer")  # admin | investigator | viewer
    is_active = Column(Boolean, default=True)
    is_verified = Column(Boolean, default=False)  # email verification
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # Business details
    company_name = Column(String(255), nullable=True)
    job_title = Column(String(255), nullable=True)
    phone = Column(String(50), nullable=True)

    cases = relationship("Case", back_populates="owner")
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
    status = Column(String(50), default="open")  # open | closed | archived
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    owner = relationship("User", back_populates="cases")
    evidence_items = relationship("Evidence", back_populates="case")
    events = relationship("Event", back_populates="case")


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