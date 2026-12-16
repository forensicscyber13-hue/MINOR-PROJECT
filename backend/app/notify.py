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
    """Everyone entitled to case updates: every Administrator plus every
    investigator holding an ACTIVE assignment.

    The submitting investigator is included only while assigned — an
    unassigned submission is visible to the Administrator alone, so a
    report-ready notification never reaches someone who cannot open it."""
    ids = admin_ids(db)
    ids.extend(
        a.user_id
        for a in db.query(models.CaseAssignment)
        .filter(
            models.CaseAssignment.case_id == case.id,
            models.CaseAssignment.status == "active",
        )
        .all()
    )
    return ids
