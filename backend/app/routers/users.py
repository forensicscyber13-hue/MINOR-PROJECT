"""User management routes: delete account, API keys, preferences, data deletion."""
import secrets
from datetime import datetime, timedelta, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app import models, schemas
from app.auth import get_password_hash, verify_password
from app.deps import get_current_user, require_role, require_admin
from app.config import settings

router = APIRouter(prefix="/users", tags=["users"])


def _generate_api_key() -> str:
    """Generate a key like ef_sk_live_<random>"""
    return "ef_sk_" + secrets.token_urlsafe(32)


@router.get("/me", response_model=schemas.UserOut)
def get_my_profile(current_user: models.User = Depends(get_current_user)):
    return current_user


@router.put("/me", response_model=schemas.UserOut)
def update_my_profile(
    data: schemas.UserProfileUpdate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.company_name is not None:
        current_user.company_name = data.company_name
    if data.job_title is not None:
        current_user.job_title = data.job_title
    if data.phone is not None:
        current_user.phone = data.phone
    db.commit()
    db.refresh(current_user)
    return current_user


@router.post("/change-password")
def change_password(
    data: schemas.ChangePassword,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(data.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    current_user.hashed_password = get_password_hash(data.new_password)
    db.add(models.AuditLog(
        user_id=current_user.id,
        action="password_change",
        resource_type="user",
        resource_id=current_user.id,
        details="Password changed via settings",
    ))
    db.commit()
    return {"detail": "Password changed successfully."}


# ---- API Keys ----


@router.get("/api-keys", response_model=List[schemas.APIKeyOut])
def list_api_keys(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(models.UserAPIKey)
        .filter(models.UserAPIKey.user_id == current_user.id)
        .order_by(models.UserAPIKey.created_at.desc())
        .all()
    )


@router.post("/api-keys", response_model=schemas.APIKeyResponse)
def create_api_key(
    data: schemas.APIKeyCreate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    full_key = _generate_api_key()
    key_prefix = full_key[:8]
    key_hash = get_password_hash(full_key)  # store hash

    expires_at = None
    if data.expires_in_days:
        expires_at = datetime.now(timezone.utc) + timedelta(days=data.expires_in_days)

    db_key = models.UserAPIKey(
        user_id=current_user.id,
        name=data.name,
        key_prefix=key_prefix,
        key_hash=key_hash,
        expires_at=expires_at,
    )
    db.add(db_key)
    db.commit()
    db.refresh(db_key)

    db.add(models.AuditLog(
        user_id=current_user.id,
        action="api_key_create",
        resource_type="api_key",
        resource_id=db_key.id,
        details=f"Created API key: {data.name}",
    ))
    db.commit()

    return schemas.APIKeyResponse(
        id=db_key.id,
        key=full_key,
        key_prefix=key_prefix,
        name=data.name,
    )


@router.delete("/api-keys/{key_id}")
def delete_api_key(
    key_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    key = (
        db.query(models.UserAPIKey)
        .filter(models.UserAPIKey.id == key_id, models.UserAPIKey.user_id == current_user.id)
        .first()
    )
    if not key:
        raise HTTPException(status_code=404, detail="API key not found")
    db.delete(key)
    db.add(models.AuditLog(
        user_id=current_user.id,
        action="api_key_delete",
        resource_type="api_key",
        resource_id=key_id,
        details=f"Deleted API key: {key.name}",
    ))
    db.commit()
    return {"detail": "API key deleted."}


# ---- Preferences ----


@router.get("/preferences", response_model=schemas.UserPreferencesOut)
def get_preferences(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prefs = (
        db.query(models.UserPreferences)
        .filter(models.UserPreferences.user_id == current_user.id)
        .first()
    )
    if not prefs:
        prefs = models.UserPreferences(user_id=current_user.id)
        db.add(prefs)
        db.commit()
        db.refresh(prefs)
    return prefs


@router.put("/preferences", response_model=schemas.UserPreferencesOut)
def update_preferences(
    data: schemas.UserPreferencesUpdate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prefs = (
        db.query(models.UserPreferences)
        .filter(models.UserPreferences.user_id == current_user.id)
        .first()
    )
    if not prefs:
        prefs = models.UserPreferences(user_id=current_user.id)
        db.add(prefs)

    if data.theme is not None:
        prefs.theme = data.theme
    if data.language is not None:
        prefs.language = data.language
    if data.email_notifications is not None:
        prefs.email_notifications = data.email_notifications

    db.commit()
    db.refresh(prefs)
    return prefs


# ---- Data Deletion Request ----


@router.post("/data-deletion-request", response_model=schemas.DataDeletionRequestOut)
def request_data_deletion(
    data: schemas.DataDeletionRequestCreate,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = models.DataDeletionRequest(
        user_id=current_user.id,
        reason=data.reason,
        status="pending",
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    db.add(models.AuditLog(
        user_id=current_user.id,
        action="data_deletion_request",
        resource_type="user",
        resource_id=current_user.id,
        details=f"Data deletion requested: {data.reason or 'No reason provided'}",
    ))
    db.commit()
    return req


@router.get("/data-deletion-request", response_model=List[schemas.DataDeletionRequestOut])
def list_data_deletion_requests(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(models.DataDeletionRequest)
        .filter(models.DataDeletionRequest.user_id == current_user.id)
        .order_by(models.DataDeletionRequest.created_at.desc())
        .all()
    )


# ---- Delete Account ----


@router.delete("/delete-account")
def delete_account(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Soft-delete account: deactivate user, anonymize data.
    In production, schedule hard deletion after retention period.
    """
    # Deactivate account
    current_user.is_active = False
    current_user.username = f"deleted_{current_user.id}"
    current_user.email = f"deleted_{current_user.id}@evidencefusion.local"
    current_user.hashed_password = ""
    current_user.company_name = None
    current_user.job_title = None
    current_user.phone = None

    # Anonymize audit logs (keep for compliance but remove PII)
    db.query(models.AuditLog).filter(models.AuditLog.user_id == current_user.id).update(
        {models.AuditLog.details: "Anonymized - account deleted"}
    )

    # Revoke API keys
    db.query(models.UserAPIKey).filter(
        models.UserAPIKey.user_id == current_user.id
    ).update({models.UserAPIKey.is_active: False})

    # Create data deletion request record
    db.add(models.DataDeletionRequest(
        user_id=current_user.id,
        reason="User-initiated account deletion",
        status="completed",
        processed_at=datetime.now(timezone.utc),
        processed_by=current_user.id,
    ))

    db.add(models.AuditLog(
        user_id=current_user.id,
        action="account_delete",
        resource_type="user",
        resource_id=current_user.id,
        details="Account deleted by user",
    ))
    db.commit()

    return {"detail": "Account deleted successfully. All data has been anonymized."}


# ---- Administrator: Investigator account management ----


def _user_out(db: Session, user: models.User) -> schemas.AdminUserOut:
    out = schemas.AdminUserOut.model_validate(user)
    out.cases_owned = (
        db.query(models.Case).filter(models.Case.owner_id == user.id).count()
    )
    return out


@router.get("/", response_model=List[schemas.AdminUserOut])
def list_users(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Administrator: all accounts (only admin and investigator exist)."""
    users = (
        db.query(models.User)
        .filter(models.User.username.notlike("deleted_%"))
        .order_by(models.User.id)
        .all()
    )
    return [_user_out(db, u) for u in users]


@router.patch("/{user_id}", response_model=schemas.AdminUserOut)
def manage_user(
    user_id: int,
    data: schemas.UserManageIn,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Administrator activates/deactivates accounts and moves users between
    the two roles (admin <-> investigator). The viewer role no longer exists."""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot modify your own account here")

    changed = []
    if data.role is not None:
        if data.role not in ("admin", "investigator"):
            raise HTTPException(
                status_code=400,
                detail='role must be "admin" or "investigator" (viewer no longer exists)',
            )
        if data.role != user.role:
            if user.role == "admin" and data.role != "admin":
                admins = (
                    db.query(models.User)
                    .filter(models.User.role == "admin", models.User.is_active.is_(True))
                    .count()
                )
                if admins <= 1:
                    raise HTTPException(
                        status_code=400,
                        detail="Cannot demote the last active administrator",
                    )
            changed.append(f"role {user.role} -> {data.role}")
            user.role = data.role

    if data.is_active is not None and data.is_active != user.is_active:
        if user.is_active and not data.is_active and user.role == "admin":
            admins = (
                db.query(models.User)
                .filter(models.User.role == "admin", models.User.is_active.is_(True))
                .count()
            )
            if admins <= 1:
                raise HTTPException(
                    status_code=400,
                    detail="Cannot deactivate the last active administrator",
                )
        changed.append("activated" if data.is_active else "deactivated")
        user.is_active = data.is_active

    if not changed:
        return _user_out(db, user)

    db.add(models.AuditLog(
        user_id=current_user.id,
        action="manage_user",
        resource_type="user",
        resource_id=user.id,
        details=f"Updated {user.username}: {', '.join(changed)}",
    ))
    db.commit()
    db.refresh(user)
    return _user_out(db, user)