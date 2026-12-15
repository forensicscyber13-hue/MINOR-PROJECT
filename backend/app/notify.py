"""In-app notifications for the Admin <-> Investigator workflow.

`notify()` only stages rows — callers commit once with their other changes,
so a review decision and its notification land atomically.
"""
from app import models


def notify(db, user_ids, case_id, kind: str, message: str) -> None:
    """Queue a notification for each distinct, existing user id."""
    seen: set[int] = set()
    for uid in user_ids:
        if not uid or uid in seen:
            continue
        seen.add(uid)
        db.add(
            models.CaseNotification(
                user_id=uid,
                case_id=case_id,
                kind=kind,
                message=message[:500],
            )
        )


def admin_ids(db) -> list[int]:
    """All active Administrators (submission queues, review outcomes)."""
    return [
        u.id
        for u in db.query(models.User)
        .filter(models.User.role == "admin", models.User.is_active.is_(True))
        .all()
    ]


def case_participants(db, case: models.Case) -> list[int]:
    """Everyone with a stake in a case: owner, assigned and shared users."""
    ids = [case.owner_id]
    if case.assigned_to:
        ids.append(case.assigned_to)
    ids.extend(a.user_id for a in (case.assignments or []))
    return ids
