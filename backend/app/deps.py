from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session
from app.database import SessionLocal, get_db
from app import models
from app.security import decode_token
from app.config import settings

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = decode_token(token)
        if payload is None:
            raise credentials_exception
        username: str | None = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    user = db.query(models.User).filter(models.User.username == username).first()
    if user is None or not user.is_active:
        raise credentials_exception
    return user


def require_role(allowed_roles: list[str]):
    def role_checker(current_user: models.User = Depends(get_current_user)):
        if current_user.role not in allowed_roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN)
        return current_user
    return role_checker


# Administrator-only dependency (forensic engines, audit log, user management).
require_admin = require_role(["admin"])


def active_assignment(db: Session, user: models.User,
                      case: models.Case | None) -> models.CaseAssignment | None:
    """The caller's ACTIVE assignment row for this case, if any.

    Only an Administrator-created assignment grants an Investigator access;
    rows in any other state (revoked, legacy) grant nothing."""
    if case is None or user is None:
        return None
    return (
        db.query(models.CaseAssignment)
        .filter(
            models.CaseAssignment.case_id == case.id,
            models.CaseAssignment.user_id == user.id,
            models.CaseAssignment.status == "active",
        )
        .first()
    )


def can_access_case(db: Session, user: models.User, case: models.Case) -> bool:
    """Assignment-only, IDOR-proof authorization for one case.

    A case id, case number, report id or evidence id is an identifier, never
    an authorization token: every request must pass through this check.
    Access is granted to
      * the Administrator (unrestricted), and
      * an Investigator holding an ACTIVE assignment row the Administrator
        created for exactly this case and exactly this user.
    Submitting a case, owning it, or knowing its id grants nothing: the
    submitting investigator has zero access until the Administrator assigns
    the case, and revocation (status -> revoked) blocks every path at once.
    """
    if user.role == "admin":
        return True
    return active_assignment(db, user, case) is not None


def ensure_case_access(db: Session, user: models.User, case: models.Case | None,
                       not_found: str = "Case not found") -> models.Case:
    """404 when the case does not exist, 403 when the caller may not see it.

    The 403 detail is deliberately generic: it never reveals who owns or is
    assigned to the case, or why access was denied."""
    if case is None:
        raise HTTPException(status_code=404, detail=not_found)
    if not can_access_case(db, user, case):
        raise HTTPException(status_code=403, detail="Not authorized for this case")
    return case
