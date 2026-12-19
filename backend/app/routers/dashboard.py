"""Dashboard statistics — exactly eight counters per role, all real.

Every value is a COUNT over rows that exist right now: no hardcoded
numbers, no cached claims. Administrators see system-wide counters;
Investigators see counters scoped to the cases they are ASSIGNED to, so
one response shape serves both roles.
"""
from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app import models, schemas
from app.deps import get_current_user

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _assigned_case_ids(db: Session, user: models.User):
    return (
        db.query(models.CaseAssignment.case_id)
        .filter(
            models.CaseAssignment.user_id == user.id,
            models.CaseAssignment.status == "active",
        )
        .subquery()
    )


def _count(db: Session, model, *filters) -> int:
    q = db.query(func.count(model.id))
    for f in filters:
        q = q.filter(f)
    return q.scalar() or 0


@router.get("/stats", response_model=schemas.DashboardStatsOut)
def dashboard_stats(db: Session = Depends(get_db),
                    current_user: models.User = Depends(get_current_user)):
    """Eight role-scoped counters computed from the database."""
    counters: list[schemas.StatCounter] = []

    if current_user.role == "admin":
        pending = _count(db, models.Case, models.Case.status.in_(
            ("submitted", "pending_review", "additional_info_required")))
        active = _count(db, models.Case, models.Case.status.in_(
            ("accepted", "under_examination", "report_in_progress",
             "additional_info_required")))
        counters = [
            schemas.StatCounter(key="total_cases", label="Total Cases",
                                value=_count(db, models.Case)),
            schemas.StatCounter(key="pending_review", label="Awaiting Review",
                                value=pending),
            schemas.StatCounter(key="under_examination",
                                label="Under Examination", value=active),
            schemas.StatCounter(key="evidence_items", label="Evidence Items",
                                value=_count(db, models.Evidence)),
            schemas.StatCounter(key="reports_released",
                                label="Reports Released",
                                value=_count(db, models.InvestigationReport,
                                             models.InvestigationReport.status
                                             == "released")),
            schemas.StatCounter(key="reports_awaiting_approval",
                                label="Awaiting Approval",
                                value=_count(db, models.InvestigationReport,
                                             models.InvestigationReport.status
                                             == "pending_approval")),
            schemas.StatCounter(key="active_assignments",
                                label="Active Assignments",
                                value=_count(db, models.CaseAssignment,
                                             models.CaseAssignment.status
                                             == "active")),
            schemas.StatCounter(key="analysis_runs",
                                label="Analysis Runs Executed",
                                value=_count(db, models.AnalysisRun,
                                             models.AnalysisRun.status
                                             == "executed")),
        ]
    else:
        case_ids = _assigned_case_ids(db, current_user)
        my_cases = _count(db, models.Case, models.Case.id.in_(case_ids))
        my_evidence = _count(db, models.Evidence,
                             models.Evidence.case_id.in_(case_ids))
        released = (
            db.query(models.InvestigationReport)
            .filter(models.InvestigationReport.case_id.in_(case_ids),
                    models.InvestigationReport.status == "released")
            .all()
        )
        released_ids = [r.id for r in released]
        my_feedback = _count(db, models.InvestigatorFeedback,
                             models.InvestigatorFeedback.investigator_id
                             == current_user.id)
        feedback_report_ids = {
            fb.report_id
            for fb in db.query(models.InvestigatorFeedback.report_id)
            .filter(models.InvestigatorFeedback.investigator_id == current_user.id)
            .all()
            if fb.report_id
        }
        awaiting_feedback = sum(
            1 for r in released if r.id not in feedback_report_ids
        )
        counters = [
            schemas.StatCounter(key="my_cases", label="My Cases",
                                value=my_cases),
            schemas.StatCounter(key="my_evidence", label="Evidence Items",
                                value=my_evidence),
            schemas.StatCounter(key="released_reports",
                                label="Released Reports", value=len(released)),
            schemas.StatCounter(key="awaiting_feedback",
                                label="Awaiting My Feedback",
                                value=awaiting_feedback),
            schemas.StatCounter(key="my_feedback", label="Feedback Filed",
                                value=my_feedback),
            schemas.StatCounter(key="analysis_runs",
                                label="Analysis Runs",
                                value=_count(db, models.AnalysisRun,
                                             models.AnalysisRun.case_id
                                             .in_(case_ids))),
            schemas.StatCounter(key="unread_notifications",
                                label="Unread Notifications",
                                value=_count(db, models.CaseNotification,
                                             models.CaseNotification.user_id
                                             == current_user.id,
                                             models.CaseNotification.is_read
                                             .is_(False))),
            schemas.StatCounter(key="submissions_in_review",
                                label="My Submissions In Review",
                                value=_count(db, models.Case,
                                             models.Case.owner_id
                                             == current_user.id,
                                             models.Case.status.in_(
                                                 ("submitted", "pending_review",
                                                  "additional_info_required")))),
        ]

    return schemas.DashboardStatsOut(role=current_user.role, counters=counters)
