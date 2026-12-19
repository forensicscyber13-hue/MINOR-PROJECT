"""Persisted executions of the three forensic modules.

`run_module()` executes one module against a case and STORES the execution
(AnalysisRun) plus every per-item output (AnalysisResult) so that report
generation reads saved, traceable results instead of recomputing — and
never invents — anything.

Statuses (stored, shown in UI and report section 13):
  * executed         — the module ran to completion (results may include
                       mismatches/failures at item level, reported in stats)
  * failed           — an error stopped the run; `error` holds the message
  * not_applicable   — the module cannot produce meaningful output for this
                       case (e.g. no evidence to verify); `error` holds why
A module that has never been run has no row at all: reports then show
"Not Executed". Original evidence files are only ever READ (hashed),
never written.
"""
import json
import os
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app import models
from app.services import anti_trace_service, threat_replay_service
from app.utils import hash_utils

MODULES = ("evidence_fusion", "anti_trace", "threat_replay")

MODULE_LABELS = {
    "evidence_fusion": "EvidenceFusion",
    "anti_trace": "AntiTrace",
    "threat_replay": "ThreatReplay",
}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _finish(db: Session, run: models.AnalysisRun, status: str,
            summary: str | None = None, error: str | None = None,
            stats: dict | None = None) -> models.AnalysisRun:
    run.status = status
    run.summary = summary
    run.error = error
    run.stats_json = json.dumps(stats or {})
    run.finished_at = _now()
    db.add(run)
    db.flush()
    return run


def _add_result(db: Session, run: models.AnalysisRun, label: str,
                detail: str | None, status: str = "ok",
                evidence_id: int | None = None, data: dict | None = None) -> None:
    db.add(models.AnalysisResult(
        run_id=run.id,
        evidence_id=evidence_id,
        label=label[:255],
        detail=detail,
        status=status,
        data_json=json.dumps(data or {}),
    ))


# ---------------------------------------------------------------------------
# Module: AntiTrace — integrity verification (re-hash stored working copies)
# ---------------------------------------------------------------------------

def _run_anti_trace(db: Session, case: models.Case,
                    run: models.AnalysisRun) -> tuple[str, str | None, str | None, dict]:
    evidence_items = (
        db.query(models.Evidence)
        .filter(models.Evidence.case_id == case.id)
        .order_by(models.Evidence.id)
        .all()
    )
    if not evidence_items:
        return ("not_applicable", None,
                "No evidence items are attached to this case — integrity "
                "verification has nothing to examine.", {"checked": 0})

    checked = valid = mismatched = missing = 0
    for ev in evidence_items:
        if not ev.storage_path or not os.path.isfile(ev.storage_path):
            # Recorded as an item-level failure; the run itself still
            # completed for the remaining evidence.
            missing += 1
            _add_result(
                db, run,
                label=ev.original_filename,
                detail="Stored working copy is no longer present on disk — "
                       "hashes cannot be re-verified.",
                status="fail", evidence_id=ev.id,
                data={"stored_sha256": ev.sha256, "stored_sha512": ev.sha512},
            )
            continue
        try:
            res = anti_trace_service.verify_integrity(db, ev.id)
        except Exception as exc:  # per-item isolation: one bad file ≠ failed run
            _add_result(db, run, label=ev.original_filename,
                        detail=f"Verification error: {exc}",
                        status="fail", evidence_id=ev.id)
            continue
        checked += 1
        if res["integrity_valid"]:
            valid += 1
            item_status = "ok"
        else:
            mismatched += 1
            item_status = "fail"
        if res.get("anomaly_detected") and item_status == "ok":
            item_status = "warn"
        _add_result(
            db, run,
            label=ev.original_filename,
            detail=res["details"],
            status=item_status,
            evidence_id=ev.id,
            data={
                "stored_sha256": res["stored_sha256"],
                "computed_sha256": res["computed_sha256"],
                "stored_sha512": res["stored_sha512"],
                "computed_sha512": res["computed_sha512"],
                "integrity_valid": res["integrity_valid"],
                "anomalies": res.get("anomalies", []),
            },
        )

    stats = {"checked": checked, "valid": valid, "mismatched": mismatched,
             "missing_files": missing, "total_evidence": len(evidence_items)}
    if checked == 0 and len(evidence_items) > 0:
        return ("failed", None,
                "No stored evidence file could be read from disk — "
                "verification could not run.", stats)
    summary = (f"Re-hashed {checked} of {len(evidence_items)} evidence files: "
               f"{valid} intact, {mismatched} mismatched"
               + (f", {missing} missing on disk" if missing else "") + ".")
    return ("executed", summary, None, stats)


# ---------------------------------------------------------------------------
# Module: ThreatReplay — timeline reconstruction + MITRE mapping from events
# ---------------------------------------------------------------------------

def _run_threat_replay(db: Session, case: models.Case,
                       run: models.AnalysisRun) -> tuple[str, str | None, str | None, dict]:
    events = (
        db.query(models.Event)
        .filter(models.Event.case_id == case.id)
        .order_by(models.Event.timestamp.asc())
        .all()
    )
    if not events:
        return ("not_applicable", None,
                "No timeline events are recorded for this case — timeline "
                "reconstruction and MITRE mapping have nothing to analyse.",
                {"events": 0})

    techniques: set[str] = set()
    for ev in events:
        mapped = threat_replay_service.MITRE_MAP.get(ev.mitre_technique or "")
        name, tactic = mapped if mapped else ("Unknown", "Unknown")
        if ev.mitre_technique:
            techniques.add(ev.mitre_technique)
        ts = ev.timestamp.isoformat() if ev.timestamp else "unknown"
        _add_result(
            db, run,
            label=f"{ts} · {ev.event_type}",
            detail=(ev.description or ev.source or "No description recorded")
                   + (f" [{ev.mitre_technique} {name} / {tactic}]"
                      if ev.mitre_technique else ""),
            status="ok",
            evidence_id=ev.evidence_id,
            data={
                "timestamp": ts,
                "event_type": ev.event_type,
                "source": ev.source,
                "mitre_technique": ev.mitre_technique,
                "mitre_name": name if ev.mitre_technique else None,
                "mitre_tactic": tactic if ev.mitre_technique else None,
                "confidence": ev.confidence,
            },
        )

    stats = {"events": len(events), "techniques": len(techniques),
             "first_event": events[0].timestamp.isoformat() if events[0].timestamp else None,
             "last_event": events[-1].timestamp.isoformat() if events[-1].timestamp else None}
    summary = (f"Reconstructed a {len(events)}-event timeline with "
               f"{len(techniques)} distinct MITRE ATT&CK technique(s).")
    return ("executed", summary, None, stats)


# ---------------------------------------------------------------------------
# Module: EvidenceFusion — correlation analysis across evidence items
# ---------------------------------------------------------------------------

def _run_evidence_fusion(db: Session, case: models.Case,
                         run: models.AnalysisRun) -> tuple[str, str | None, str | None, dict]:
    evidence_items = (
        db.query(models.Evidence)
        .filter(models.Evidence.case_id == case.id)
        .order_by(models.Evidence.id)
        .all()
    )
    if len(evidence_items) < 2:
        return ("not_applicable", None,
                "Fewer than two evidence items are attached — cross-evidence "
                "correlation has nothing to compare.",
                {"evidence": len(evidence_items), "correlations": 0})

    pairs: list[tuple[models.Evidence, models.Evidence, str, str]] = []

    # 1) Identical SHA-256 -> proven duplicate content
    by_sha: dict[str, list] = {}
    for ev in evidence_items:
        if ev.sha256:
            by_sha.setdefault(ev.sha256, []).append(ev)
    hash_matches = 0
    for sha, group in by_sha.items():
        if len(group) > 1:
            for i in range(len(group)):
                for j in range(i + 1, len(group)):
                    hash_matches += 1
                    pairs.append((
                        group[i], group[j], "hash_match",
                        f"Identical SHA-256 ({sha}) — duplicate content confirmed.",
                    ))

    # 2) Identical file size (without hash equality) -> common characteristic
    by_size: dict[int, list] = {}
    for ev in evidence_items:
        if ev.file_size:
            by_size.setdefault(ev.file_size, []).append(ev)
    size_matches = 0
    for size, group in by_size.items():
        if len(group) > 1:
            for i in range(len(group)):
                for j in range(i + 1, len(group)):
                    a, b = group[i], group[j]
                    if a.sha256 and a.sha256 == b.sha256:
                        continue  # already reported as hash_match
                    size_matches += 1
                    pairs.append((
                        a, b, "shared_attribute",
                        f"Identical file size ({size} bytes) — common origin "
                        "worth examiner review (hashes differ).",
                    ))

    for a, b, ctype, details in pairs:
        _add_result(
            db, run,
            label=f"{a.original_filename} ↔ {b.original_filename}",
            detail=details,
            status="ok",
            evidence_id=a.id,
            data={"related_evidence_id": b.id, "related_filename": b.original_filename,
                  "correlation_type": ctype, "strength": 1.0 if ctype == "hash_match" else 0.5},
        )
        _persist_correlation(db, case.id, a.id, b.id, ctype,
                             1.0 if ctype == "hash_match" else 0.5, details)

    stats = {"evidence": len(evidence_items), "correlations": len(pairs),
             "hash_matches": hash_matches, "shared_attributes": size_matches}
    if not pairs:
        summary = (f"Examined {len(evidence_items)} evidence items — no "
                   "correlations found (all hashes and sizes distinct).")
    else:
        summary = (f"Examined {len(evidence_items)} evidence items — "
                   f"{len(pairs)} correlation(s) found "
                   f"({hash_matches} hash match(es), {size_matches} size match(es)).")
    return ("executed", summary, None, stats)


def _persist_correlation(db: Session, case_id: int, evidence_id: int,
                         related_id: int, ctype: str, strength: float,
                         details: str) -> None:
    """Store a correlation row once — re-running a module must not append
    duplicate rows for the same pair."""
    existing = (
        db.query(models.Correlation)
        .filter(
            models.Correlation.case_id == case_id,
            models.Correlation.evidence_id == evidence_id,
            models.Correlation.related_evidence_id == related_id,
            models.Correlation.correlation_type == ctype,
        )
        .first()
    )
    if existing is None:
        db.add(models.Correlation(
            case_id=case_id, evidence_id=evidence_id,
            related_evidence_id=related_id, correlation_type=ctype,
            strength=strength, details=details,
        ))
        db.flush()


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def run_module(db: Session, case: models.Case, module: str,
               user: models.User) -> models.AnalysisRun:
    """Execute one module against `case` and persist the run + results.

    The whole run is committed atomically by the caller together with its
    audit entry; on an unexpected error the run is stored as `failed`
    (so the UI/report can honestly show the failure) rather than lost."""
    if module not in MODULES:
        raise ValueError(f"Unknown module '{module}'. Valid: {', '.join(MODULES)}")

    run = models.AnalysisRun(
        case_id=case.id, module=module, status="pending",
        executed_by=user.id, started_at=_now(),
    )
    db.add(run)
    db.flush()

    try:
        if module == "anti_trace":
            status, summary, error, stats = _run_anti_trace(db, case, run)
        elif module == "threat_replay":
            status, summary, error, stats = _run_threat_replay(db, case, run)
        else:
            status, summary, error, stats = _run_evidence_fusion(db, case, run)
        _finish(db, run, status, summary=summary, error=error, stats=stats)
    except Exception as exc:  # never lose the record of a failed execution
        db.rollback()
        run = models.AnalysisRun(
            case_id=case.id, module=module, status="failed",
            executed_by=user.id, started_at=_now(),
        )
        db.add(run)
        db.flush()
        _finish(db, run, "failed",
                summary=f"{MODULE_LABELS[module]} execution failed.",
                error=str(exc)[:2000], stats={})
    return run


def latest_runs_by_module(db: Session, case_id: int) -> dict[str, models.AnalysisRun]:
    """The most recent run per module for a case (module -> run)."""
    runs = (
        db.query(models.AnalysisRun)
        .filter(models.AnalysisRun.case_id == case_id)
        .order_by(models.AnalysisRun.id.desc())
        .all()
    )
    latest: dict[str, models.AnalysisRun] = {}
    for run in runs:  # descending ids -> first seen wins
        if run.module not in latest:
            latest[run.module] = run
    return latest


def case_analysis_status(latest: dict[str, models.AnalysisRun]) -> str:
    """Aggregate the three module states into one case-level status."""
    if not latest:
        return "not_run"
    statuses = [r.status for r in latest.values()]
    if "failed" in statuses:
        return "failed"
    if len(latest) == len(MODULES) and all(s == "executed" for s in statuses):
        return "executed"
    return "partial"
