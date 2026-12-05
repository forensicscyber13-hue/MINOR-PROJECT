"""Extended auth routes: password reset, email verification, change password."""
import secrets
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.orm import Session
from app.database import get_db
from app import models, schemas
from app.auth import get_password_hash, verify_password
from app.security import create_access_token
from app.deps import get_current_user
from app.config import settings

router = APIRouter(prefix="/auth", tags=["auth-extended"])


def _generate_token() -> str:
    return secrets.token_urlsafe(32)


def _send_email_stub(to_email: str, subject: str, body: str) -> None:
    """
    Stub for email sending. In production, integrate with SendGrid, AWS SES,
    Cloudflare Email Workers, or SMTP. For local/dev, emails are logged.
    """
    print(f"=" * 60)
    print(f"EMAIL STUB - TO: {to_email}")
    print(f"SUBJECT: {subject}")
    print(f"BODY: {body}")
    print(f"=" * 60)


@router.post("/password-reset-request")
def password_reset_request(
    data: schemas.PasswordResetRequest,
    db: Session = Depends(get_db),
):
    user = db.query(models.User).filter(models.User.email == data.email).first()
    if not user:
        # Don't reveal whether email exists
        return {"detail": "If an account exists, a reset link has been sent."}

    # Invalidate any existing unused tokens
    db.query(models.PasswordResetToken).filter(
        models.PasswordResetToken.user_id == user.id,
        models.PasswordResetToken.used == False,
    ).update({models.PasswordResetToken.used: True})

    token = _generate_token()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=1)
    db.add(
        models.PasswordResetToken(
            user_id=user.id,
            token=token,
            expires_at=expires_at,
        )
    )
    db.commit()

    reset_url = f"{settings.APP_NAME.lower().replace(' ', '-')}.app/reset-password?token={token}"
    _send_email_stub(
        to_email=user.email,
        subject="Reset your EvidenceFusion AI password",
        body=f"Click here to reset your password: {reset_url}\nThis link expires in 1 hour.",
    )
    return {"detail": "If an account exists, a reset link has been sent."}


@router.post("/password-reset-confirm")
def password_reset_confirm(
    data: schemas.PasswordResetConfirm,
    db: Session = Depends(get_db),
):
    token_row = (
        db.query(models.PasswordResetToken)
        .filter(
            models.PasswordResetToken.token == data.token,
            models.PasswordResetToken.used == False,
        )
        .first()
    )
    if not token_row or token_row.expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")

    user = db.query(models.User).filter(models.User.id == token_row.user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=400, detail="User not found or inactive")

    user.hashed_password = get_password_hash(data.new_password)
    token_row.used = True
    db.add(models.AuditLog(
        user_id=user.id,
        action="password_change",
        resource_type="user",
        resource_id=user.id,
        details="Password reset via token",
    ))
    db.commit()
    return {"detail": "Password reset successful. Please log in."}


@router.post("/verify-email")
def verify_email(data: schemas.EmailVerify, db: Session = Depends(get_db)):
    token_row = (
        db.query(models.EmailVerificationToken)
        .filter(
            models.EmailVerificationToken.token == data.token,
            models.EmailVerificationToken.used == False,
        )
        .first()
    )
    if not token_row or token_row.expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Invalid or expired verification token")

    user = db.query(models.User).filter(models.User.id == token_row.user_id).first()
    if not user:
        raise HTTPException(status_code=400, detail="User not found")

    user.is_verified = True
    token_row.used = True
    db.add(models.AuditLog(
        user_id=user.id,
        action="email_verify",
        resource_type="user",
        resource_id=user.id,
        details="Email verified via token",
    ))
    db.commit()
    return {"detail": "Email verified successfully."}


@router.post("/resend-verification")
def resend_verification(
    data: schemas.ResendVerification,
    db: Session = Depends(get_db),
):
    user = db.query(models.User).filter(models.User.email == data.email).first()
    if not user:
        return {"detail": "If an account exists, a verification email has been sent."}
    if user.is_verified:
        return {"detail": "Email is already verified."}

    # Invalidate old tokens
    db.query(models.EmailVerificationToken).filter(
        models.EmailVerificationToken.user_id == user.id,
        models.EmailVerificationToken.used == False,
    ).update({models.EmailVerificationToken.used: True})

    token = _generate_token()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=24)
    db.add(
        models.EmailVerificationToken(
            user_id=user.id,
            token=token,
            expires_at=expires_at,
        )
    )
    db.commit()

    verify_url = f"{settings.APP_NAME.lower().replace(' ', '-')}.app/verify-email?token={token}"
    _send_email_stub(
        to_email=user.email,
        subject="Verify your EvidenceFusion AI email",
        body=f"Click here to verify your email: {verify_url}\nThis link expires in 24 hours.",
    )
    return {"detail": "If an account exists, a verification email has been sent."}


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