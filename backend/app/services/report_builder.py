"""Build the 15-section forensic report from SAVED case data only.

Every section is composed from rows that already exist in the database:
the case record, its evidence (hashes/metadata), the persisted analysis
runs and their per-item results, assignment history, audit records and
report workflow timestamps. Nothing is invented: missing inputs produce
the explicit markers the specification requires —
    "Not Executed"      the module was never run for this case
    "Not Available"     the information does not exist in the system
    "Not Applicable"    the module cannot apply, with the reason
AI-generated text (section 12) is always labelled as an automated
suggestion and kept separate from verified findings.

Blocks — the shared vocabulary of the web preview and the PDF:
    {"type": "kv",    "label": str, "value": str}
    {"type": "p",     "text": str}
    {"type": "ul",    "items": [str, ...]}
    {"type": "table", "headers": [str], "rows": [[str]]}
    {"type": "note",  "text": str, "tone": "info"|"warn"}
"""
import json
from datetime import datetime, timezone

from sqlalchemy.orm import Session, joinedload

from app import models
from app.config import settings
from app.services import module_runner

NA = "Not Available"
NOT_EXECUTED = "Not Executed"

MODULE_TITLES = {
    "evidence_fusion": "EvidenceFusion",
    "anti_trace": "AntiTrace",
    "threat_replay": "ThreatReplay",
}


# ---------------------------------------------------------------------------
# Small formatting helpers
# ---------------------------------------------------------------------------

def _dt(value) -> str:
    """Format a stored timestamp for the report; never invent one."""
    if not value:
        return NA
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")


def _date(value) -> str:
    if not value:
        return NA
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).strftime("%Y-%m-%d")


def _size(n) -> str:
    if n is None:
        return NA
    n = float(n)
    for unit in ("B", "KB", "MB", "GB"):
        if n < 1024 or unit == "GB":
            return f"{n:.0f} {unit}" if unit == "B" else f"{n:.1f} {unit}"
        n /= 1024
    return f"{n:.1f} GB"


def _s(value, default: str = NA) -> str:
    if value is None:
        return default
    text = str(value).strip()
    return text if text else default


def _meta_brief(metadata_json: str | None, limit: int = 3) -> str:
    """A few real metadata facts (never fabricated) for the inventory table."""
    if not metadata_json:
        return NA
    try:
        meta = json.loads(metadata_json)
    except Exception:
        return NA
    if not isinstance(meta, dict) or not meta:
        return NA
    parts = []
    for key in ("file_name", "mime_type", "created", "modified", "size",
                "author", "title", "producer"):
        if meta.get(key) not in (None, "", []):
            parts.append(f"{key}: {meta[key]}")
        if len(parts) >= limit:
            break
    anomalies = meta.get("anomalies") or []
    if anomalies:
        parts.append(f"anomalies: {', '.join(str(a) for a in anomalies[:2])}")
    return "; ".join(parts) if parts else NA


def _run_status_label(run) -> str:
    if run is None:
        return NOT_EXECUTED
    return {"executed": "Executed", "failed": "Failed",
            "not_applicable": "Not Applicable"}.get(run.status, run.status.title())


def _note_for_missing(run, module_title: str) -> dict:
    """The exact wording the spec requires when a module has no saved output."""
    if run is None:
        return {"type": "note", "tone": "warn",
                "text": f"{module_title}: {NOT_EXECUTED} — this module has not "
                        "been run for this case, so no output is available."}
    if run.status == "not_applicable":
        return {"type": "note", "tone": "info",
                "text": f"{module_title}: Not Applicable — "
                        f"{run.error or run.summary or 'module not relevant to this case'}"}
    if run.status == "failed":
        return {"type": "note", "tone": "warn",
                "text": f"{module_title}: Failed — {run.error or 'no error detail recorded'}"}
    return None


# ---------------------------------------------------------------------------
# Data gathering
# ---------------------------------------------------------------------------

class ReportData:
    """Everything the section builder needs, loaded once and read-only."""

    def __init__(self, db: Session, case: models.Case,
                 report: models.InvestigationReport):
        self.db = db
        self.case = case
        self.report = report

        self.evidence = (
            db.query(models.Evidence)
            .filter(models.Evidence.case_id == case.id)
            .order_by(models.Evidence.id)
            .all()
        )
        self.runs = module_runner.latest_runs_by_module(db, case.id)
        self.run_list = (
            db.query(models.AnalysisRun)
            .options(joinedload(models.AnalysisRun.results))
            .filter(models.AnalysisRun.case_id == case.id)
            .order_by(models.AnalysisRun.id.asc())
            .all()
        )
        self.reports = (
            db.query(models.InvestigationReport)
            .filter(models.InvestigationReport.case_id == case.id)
            .order_by(models.InvestigationReport.version.asc())
            .all()
        )
        self.events = (
            db.query(models.Event)
            .filter(models.Event.case_id == case.id)
            .order_by(models.Event.timestamp.asc())
            .all()
        )
        self.assignment_events = (
            db.query(models.AssignmentEvent)
            .options(
                joinedload(models.AssignmentEvent.investigator),
                joinedload(models.AssignmentEvent.admin),
            )
            .filter(models.AssignmentEvent.case_id == case.id)
            .order_by(models.AssignmentEvent.created_at.asc())
            .all()
        )
        self.feedback = (
            db.query(models.InvestigatorFeedback)
            .options(joinedload(models.InvestigatorFeedback.investigator))
            .filter(models.InvestigatorFeedback.case_id == case.id)
            .order_by(models.InvestigatorFeedback.created_at.asc())
            .all()
        )

        # Anti-trace results indexed by evidence id (from the LATEST run)
        self.integrity_by_evidence: dict[int, dict] = {}
        at_run = self.runs.get("anti_trace")
        if at_run:
            for res in at_run.results:
                if res.evidence_id:
                    self.integrity_by_evidence[res.evidence_id] = res

        # Users referenced by audit/custody rows (loaded once)
        user_ids = {case.owner_id}
        if case.reviewed_by:
            user_ids.add(case.reviewed_by)
        if case.assigned_to:
            user_ids.add(case.assigned_to)
        for ev in self.evidence:
            if ev.upload_user_id:
                user_ids.add(ev.upload_user_id)
        self.users = {
            u.id: u.username
            for u in db.query(models.User)
            .filter(models.User.id.in_(user_ids or {0}))
            .all()
        } if user_ids else {}

    # -- convenience -------------------------------------------------------

    def username(self, user_id) -> str:
        if not user_id:
            return NA
        return self.users.get(user_id) or NA

    def latest_report(self) -> models.InvestigationReport | None:
        return self.reports[-1] if self.reports else None

    def report_status(self) -> str:
        return report_workflow_status(self.reports)


def report_workflow_status(reports: list) -> str:
    """Case-level report status from the stored version list."""
    if not reports:
        return "not_generated"
    latest = reports[-1]
    status = latest.status or "released"
    if status == "released":
        return "released"
    earlier_released = any((r.status or "released") == "released" for r in reports[:-1])
    if earlier_released:
        return "revised"   # a released report exists, the newest version is not out yet
    return status          # draft | pending_approval | approved | rejected


def analysis_status(runs_by_module: dict) -> str:
    return module_runner.case_analysis_status(runs_by_module)


# ---------------------------------------------------------------------------
# Chain of custody — real handling/access records only
# ---------------------------------------------------------------------------

def chain_of_custody_rows(d: ReportData) -> list[list[str]]:
    rows: list[list[str]] = []
    case = d.case

    for ev in d.evidence:
        rows.append([
            _dt(ev.uploaded_at),
            d.username(ev.upload_user_id),
            "Evidence submitted / ingested",
            f"{ev.original_filename} (ID {ev.id}) stored as working copy; "
            f"SHA-256 {ev.sha256 or NA}",
        ])

    if case.reviewed_at:
        rows.append([
            _dt(case.reviewed_at),
            d.username(case.reviewed_by),
            "Administrative review",
            f"Submission {case.submission_ref or case.case_number} reviewed"
            + (f": {_s(case.review_note, 'note recorded')}" if case.review_note else ""),
        ])
    if case.responded_at:
        rows.append([
            _dt(case.responded_at),
            d.username(case.owner_id),
            "Additional information provided",
            "Investigator responded to the review request",
        ])

    for ae in d.assignment_events:
        rows.append([
            _dt(ae.created_at),
            ae.admin.username if ae.admin else NA,
            f"Access {ae.action}",
            f"Case access {ae.action} for investigator "
            f"{ae.investigator.username if ae.investigator else NA}"
            + (f" — {ae.note}" if ae.note else ""),
        ])

    for rep in d.reports:
        label = "Generated" if rep.kind == "generated" else "Uploaded"
        rows.append([
            _dt(rep.generated_at or rep.created_at),
            (rep.generator.username if rep.kind == "generated" and rep.generator
             else (rep.uploader.username if rep.uploader else NA)),
            f"Report v{rep.version} {label.lower()}",
            f"'{rep.title}' ({rep.kind}, status {rep.status or 'released'}); "
            f"SHA-256 {rep.sha256 or NA}",
        ])
        if rep.approved_at:
            rows.append([
                _dt(rep.approved_at),
                rep.approver.username if rep.approver else NA,
                "Report approved",
                f"Report v{rep.version} approved for release"
                + (f" — {rep.approval_note}" if rep.approval_note else ""),
            ])
        if rep.released_at:
            rows.append([
                _dt(rep.released_at),
                rep.releaser.username if rep.releaser else NA,
                "Report released",
                f"Report v{rep.version} released to the assigned investigator",
            ])

    for run in d.run_list:
        rows.append([
            _dt(run.finished_at or run.started_at),
            run.executor.username if run.executor else NA,
            f"{MODULE_TITLES.get(run.module, run.module)} execution ({run.status})",
            run.summary or run.error or "",
        ])

    rows.sort(key=lambda r: r[0], reverse=True)
    return rows[:80]


# ---------------------------------------------------------------------------
# The 15 sections
# ---------------------------------------------------------------------------

def build_sections(db: Session, case: models.Case,
                   report: models.InvestigationReport) -> list[dict]:
    """Compose all 15 sections in specification order."""
    d = ReportData(db, case, report)
    builders = [
        _sec_case_identification,
        _sec_executive_summary,
        _sec_request_scope,
        _sec_evidence_inventory,
        _sec_chain_of_custody,
        _sec_methodology,
        _sec_examination_findings,
        _sec_integrity,
        _sec_timeline,
        _sec_mitre,
        _sec_correlation,
        _sec_ai_summary,
        _sec_module_status,
        _sec_findings_conclusions,
        _sec_recommendations,
    ]
    sections = []
    for idx, fn in enumerate(builders, start=1):
        blocks = fn(d)
        sections.append({
            "id": idx,
            "title": f"{idx}. {SECTION_TITLES[idx - 1]}",
            "blocks": blocks,
        })
    return sections


SECTION_TITLES = [
    "Case Identification",
    "Executive Summary",
    "Investigation Request & Scope",
    "Evidence Inventory",
    "Chain of Custody",
    "Methodology & Tools",
    "Evidence Examination Findings",
    "Integrity / AntiTrace Verification",
    "Threat Timeline Reconstruction",
    "MITRE ATT&CK Mapping",
    "Evidence Correlation Analysis",
    "AI Investigation Summary",
    "Module Execution Status",
    "Findings & Conclusions",
    "Recommendations & Appendix",
]


def _sec_case_identification(d: ReportData) -> list[dict]:
    case = d.case
    rep = d.report
    assigned = (case.assigned_investigator.username
                if case.assigned_investigator else None)
    return [
        {"type": "kv", "label": "Case ID", "value": case.case_number},
        {"type": "kv", "label": "Case title", "value": case.title},
        {"type": "kv", "label": "Case category",
         "value": _s(case.nature_of_investigation)},
        {"type": "kv", "label": "Submission date", "value": _dt(case.submitted_at or case.created_at)},
        {"type": "kv", "label": "Investigation date",
         "value": _dt(case.reviewed_at)},
        {"type": "kv", "label": "Submitted by", "value": d.username(case.owner_id)},
        {"type": "kv", "label": "Assigned investigator",
         "value": assigned or "Not Available — no investigator assigned"},
        {"type": "kv", "label": "Examining administrator",
         "value": d.username(case.reviewed_by)},
        {"type": "kv", "label": "Report ID", "value": f"RPT-{rep.id:04d}"},
        {"type": "kv", "label": "Report version", "value": f"v{rep.version}"},
        {"type": "kv", "label": "Report generation date",
         "value": _dt(rep.generated_at or rep.created_at)},
        {"type": "kv", "label": "Report status",
         "value": (rep.status or "released").replace("_", " ").title()},
    ]


def _sec_executive_summary(d: ReportData) -> list[dict]:
    case = d.case
    blocks: list[dict] = []
    blocks.append({"type": "p", "text": _s(
        case.description,
        "No case description was recorded.")})
    blocks.append({"type": "p", "text": "Purpose of investigation: " + _s(
        case.investigation_request,
        "the examination request was not recorded.")})

    if d.evidence:
        kinds = sorted({(e.mime_type or "unknown") for e in d.evidence})
        blocks.append({"type": "p", "text":
                       f"Evidence examined: {len(d.evidence)} item(s) — "
                       f"{', '.join(kinds)}."})
    else:
        blocks.append({"type": "p", "text":
                       "Evidence examined: no evidence items are attached to "
                       "this case (Not Available)."})

    findings: list[str] = []
    at_run = d.runs.get("anti_trace")
    if at_run and at_run.status == "executed":
        stats = at_run.stats
        findings.append(
            f"Integrity verification: {stats.get('valid', 0)} of "
            f"{stats.get('checked', 0)} re-hashed evidence files are intact"
            + (f"; {stats.get('mismatched', 0)} mismatched"
               if stats.get("mismatched") else "; no mismatches")
            + ".")
    fusion = d.runs.get("evidence_fusion")
    if fusion and fusion.status == "executed":
        findings.append(fusion.summary or "")
    tr = d.runs.get("threat_replay")
    if tr and tr.status == "executed":
        findings.append(tr.summary or "")
    if not findings:
        findings.append("No forensic module outputs are saved for this case "
                        "yet (Not Executed).")
    blocks.append({"type": "ul", "items": [f for f in findings if f]})

    status_label = {
        "not_generated": "no report generated",
        "draft": "draft report generated, awaiting submission for approval",
        "pending_approval": "report awaiting administrator approval",
        "approved": "report approved, awaiting release",
        "released": "report released",
        "rejected": "report rejected — revision required",
        "revised": "a revised report version is in preparation",
    }.get(report_workflow_status(d.reports), NA)
    blocks.append({"type": "p", "text":
                   f"Overall investigation status: case '{case.status}'; "
                   f"analysis {analysis_status(d.runs)}; report {status_label}."})
    return blocks


def _sec_request_scope(d: ReportData) -> list[dict]:
    case = d.case
    missing_modules = [MODULE_TITLES[m] for m in module_runner.MODULES
                       if m not in d.runs]
    limitations = []
    if not d.evidence:
        limitations.append("No evidence items were available for examination.")
    if missing_modules:
        limitations.append("Module outputs not available (Not Executed): "
                           + ", ".join(missing_modules) + ".")
    if not d.events:
        limitations.append("No timeline events were recorded — timeline-based "
                           "conclusions cannot be drawn.")
    limitations.append("Findings are limited to the data stored in this "
                       "system; no external intelligence was queried.")
    return [
        {"type": "kv", "label": "Reason for investigation",
         "value": _s(case.investigation_request)},
        {"type": "kv", "label": "Investigation objectives",
         "value": _s(case.investigation_request,
                     "Not Available — no objectives recorded.")},
        {"type": "kv", "label": "Scope of examination",
         "value": _s(case.nature_of_investigation, NA)
                  + (f" — {len(d.evidence)} evidence item(s) within this case"
                     if d.evidence else "")},
        {"type": "kv", "label": "Questions to be addressed",
         "value": _s(case.case_details,
                     "Not Available — no case details recorded.")},
        {"type": "ul", "label": "Limitations", "items": limitations},
    ]


def _sec_evidence_inventory(d: ReportData) -> list[dict]:
    if not d.evidence:
        return [{"type": "note", "tone": "warn",
                 "text": "No evidence items are attached to this case — "
                         "the inventory is empty (Not Available)."}]
    headers = ["ID", "File name", "Type", "Size", "Source", "Uploaded",
               "Metadata", "Examination status"]
    rows = []
    for ev in d.evidence:
        res = d.integrity_by_evidence.get(ev.id)
        if res is None:
            examined = "Not examined"
        elif res.status == "ok":
            examined = "Integrity verified"
        elif res.status == "warn":
            examined = "Verified with anomalies"
        else:
            examined = "Mismatch / failure"
        rows.append([
            str(ev.id),
            ev.original_filename,
            _s(ev.mime_type),
            _size(ev.file_size),
            d.username(ev.upload_user_id),
            _dt(ev.uploaded_at),
            _meta_brief(ev.metadata_json),
            examined,
        ])
    return [
        {"type": "table", "headers": headers, "rows": rows},
        {"type": "p", "text":
         "Evidence source is the user who submitted the file; every item is "
         "stored as a read-only working copy with SHA-256 and SHA-512 "
         "recorded at ingest."},
    ]


def _sec_chain_of_custody(d: ReportData) -> list[dict]:
    rows = chain_of_custody_rows(d)
    if not rows:
        return [{"type": "note", "tone": "warn",
                 "text": "No handling or access records exist for this case "
                         "(Not Available)."}]
    case = d.case
    return [
        {"type": "table",
         "headers": ["Date / time (UTC)", "Responsible user", "Action", "Record"],
         "rows": rows},
        {"type": "p", "text":
         f"Storage and preservation: original evidence files live in the "
         f"private evidence store (case_{case.id}/) and are never modified; "
         "generated reports are written to a separate report store "
         f"(case_{case.id}/). Hash values (SHA-256, SHA-512) are recorded at "
         "ingest and re-verifiable at any time via AntiTrace."},
    ]


def _sec_methodology(d: ReportData) -> list[dict]:
    rows = [
        ["EvidenceFusion AI platform", "Case management, evidence repository, report workflow",
         f"v{settings.APP_VERSION}"],
        ["SHA-256 / SHA-512 hashing", "Evidence integrity recording and re-verification",
         "Applied at ingest and by AntiTrace"],
        ["Metadata extraction", "File characteristics and anomaly detection",
         "Read-only, no binary execution"],
        ["EvidenceFusion correlation engine", "Duplicate/related evidence detection",
         _run_status_label(d.runs.get("evidence_fusion"))],
        ["AntiTrace integrity verification", "Re-hash stored copies, compare with recorded hashes",
         _run_status_label(d.runs.get("anti_trace"))],
        ["ThreatReplay reconstruction", "Chronological event timeline and MITRE ATT&CK mapping",
         _run_status_label(d.runs.get("threat_replay"))],
        ["AI summary service", "AI-assisted summarisation (labelled, unverified)",
         settings.GEMINI_MODEL if settings.GEMINI_API_KEY else "Not configured"],
    ]
    return [
        {"type": "p", "text":
         "Examination methodology: each evidence item was ingested as a "
         "read-only working copy, hashed (SHA-256/SHA-512), metadata-extracted, "
         "and then examined by the forensic modules — integrity re-verification, "
         "cross-evidence correlation, and timeline/MITRE reconstruction. "
         "Outputs are stored against the Case ID and this report only reads "
         "those saved outputs."},
        {"type": "table", "headers": ["Tool / module", "Purpose", "Version / status"],
         "rows": rows},
        {"type": "ul", "items": [
            "Examination parameters: upload limit "
            f"{settings.MAX_UPLOAD_MB} MB per file; hashing reads files "
            "sequentially without modifying them.",
            "Limitation: analysis reflects the state of the stored evidence "
            "at execution time; later evidence uploads require re-running the "
            "modules.",
        ]},
    ]


def _sec_examination_findings(d: ReportData) -> list[dict]:
    run = d.runs.get("evidence_fusion")
    note = _note_for_missing(run, "EvidenceFusion")
    if note:
        return [note]
    blocks: list[dict] = [{"type": "p", "text": run.summary or ""}]

    # File characteristics (real, from stored rows)
    if d.evidence:
        by_type: dict[str, int] = {}
        total = 0
        for ev in d.evidence:
            by_type[ev.mime_type or "unknown"] = by_type.get(ev.mime_type or "unknown", 0) + 1
            total += ev.file_size or 0
        blocks.append({"type": "p", "text":
                       f"File characteristics: {len(d.evidence)} item(s), "
                       f"{_size(total)} total; types: "
                       + ", ".join(f"{k} ({v})" for k, v in sorted(by_type.items())) + "."})

    anomalies = []
    for ev in d.evidence:
        try:
            meta = json.loads(ev.metadata_json or "{}")
        except Exception:
            meta = {}
        for a in (meta.get("anomalies") or []):
            anomalies.append(f"Evidence {ev.id} ({ev.original_filename}): {a}")
    if anomalies:
        blocks.append({"type": "ul", "label": "Metadata anomalies observed",
                       "items": anomalies})
    else:
        blocks.append({"type": "p", "text":
                       "Metadata extraction recorded no anomalies for the "
                       "examined items."})

    obs = [r for r in run.results]
    if obs:
        blocks.append({"type": "table",
                       "headers": ["Observation", "Detail"],
                       "rows": [[r.label, r.detail or ""] for r in obs[:50]]})
    else:
        blocks.append({"type": "p", "text":
                       "No entities or relationships were identified from the "
                       "examined evidence."})
    return blocks


def _sec_integrity(d: ReportData) -> list[dict]:
    run = d.runs.get("anti_trace")
    note = _note_for_missing(run, "AntiTrace")
    if note:
        return [note]

    if not d.evidence:
        return [{"type": "note", "tone": "info",
                 "text": "AntiTrace: Not Applicable — no evidence items to "
                         "verify (see module status)."}]

    rows = []
    for ev in d.evidence:
        res = d.integrity_by_evidence.get(ev.id)
        if res is None:
            rows.append([str(ev.id), ev.original_filename, "SHA-256 / SHA-512",
                         ev.sha256 or NA, NA, "Not examined", ""])
            continue
        data = res.data
        computed = data.get("computed_sha256") or ""
        valid = data.get("integrity_valid")
        if not computed:
            result = "Not verifiable"
        else:
            result = "Match — integrity confirmed" if valid else "MISMATCH"
        notes = res.detail or ""
        if data.get("anomalies"):
            notes = (notes + " | anomalies: "
                     + ", ".join(str(a) for a in data["anomalies"])).strip(" |")
        rows.append([
            str(ev.id), ev.original_filename, "SHA-256 / SHA-512",
            ev.sha256 or NA,
            computed or NA,
            result, notes,
        ])
    blocks = [
        {"type": "table",
         "headers": ["Evidence ID", "File name", "Algorithm", "Original hash",
                     "Verification hash", "Comparison result", "Mismatch / limitation"],
         "rows": rows},
        {"type": "p", "text":
         f"Execution: {_run_status_label(run)} at {_dt(run.finished_at)} "
         f"by {(run.executor.username if run.executor else NA)}. "
         + (run.summary or "")},
    ]
    stats = run.stats
    if stats.get("missing_files"):
        blocks.append({"type": "note", "tone": "warn", "text":
                       f"{stats['missing_files']} stored working copy/copies "
                       "were missing on disk and could not be re-verified "
                       "(recorded hashes remain in the inventory)."})
    if stats.get("mismatched"):
        blocks.append({"type": "note", "tone": "warn", "text":
                       f"{stats['mismatched']} hash mismatch(es) detected — "
                       "the stored working copy differs from the hash "
                       "recorded at ingest."})
    return blocks


def _sec_timeline(d: ReportData) -> list[dict]:
    run = d.runs.get("threat_replay")
    note = _note_for_missing(run, "ThreatReplay")
    if note:
        return [note]
    if not d.events:
        return [{"type": "note", "tone": "info",
                 "text": "ThreatReplay: Not Applicable — "
                         + (run.error or "no timeline events recorded.")}]

    rows = []
    for ev in d.events:
        rows.append([
            _dt(ev.timestamp),
            ev.event_type or NA,
            ev.source or NA,
            ev.description or NA,
            f"{ev.confidence:.2f}" if ev.confidence is not None else NA,
        ])
    return [
        {"type": "table",
         "headers": ["Timestamp", "Event type", "Source", "Description", "Confidence"],
         "rows": rows},
        {"type": "p", "text":
         "Events are presented chronologically as recorded in the case "
         "timeline; timestamps are shown in UTC where known. "
         + (run.summary or "")},
    ]


def _sec_mitre(d: ReportData) -> list[dict]:
    run = d.runs.get("threat_replay")
    note = _note_for_missing(run, "ThreatReplay")
    if note:
        return [note]

    mapped = [r for r in run.results if (r.data or {}).get("mitre_technique")]
    if not mapped:
        return [{"type": "note", "tone": "info",
                 "text": "No reliable MITRE ATT&CK mapping is available for "
                         "this case — none of the recorded events carry a "
                         "technique identifier."}]

    rows = []
    for r in mapped:
        data = r.data
        rows.append([
            data.get("mitre_technique") or NA,
            data.get("mitre_name") or NA,
            data.get("mitre_tactic") or NA,
            f"{data.get('timestamp', NA)} — {r.detail or ''}",
            f"{data.get('confidence', 1.0):.2f}",
        ])
    return [
        {"type": "table",
         "headers": ["Technique ID", "Technique name", "Tactic",
                     "Supporting event", "Confidence"],
         "rows": rows},
        {"type": "p", "text":
         "Mapping confidence reflects the confidence recorded on each "
         "supporting event; techniques are resolved from the case's static "
         "ATT&CK knowledge base."},
    ]


def _sec_correlation(d: ReportData) -> list[dict]:
    run = d.runs.get("evidence_fusion")
    note = _note_for_missing(run, "EvidenceFusion")
    if note:
        return [note]
    if not run.results:
        return [{"type": "p", "text":
                 run.summary or "No correlations were found among the "
                 "examined evidence items."}]
    rows = []
    for r in run.results:
        data = r.data
        rows.append([
            r.label,
            data.get("correlation_type", "correlation"),
            f"{data.get('strength', 0.0):.2f}",
            r.detail or "",
        ])
    return [
        {"type": "table",
         "headers": ["Evidence pair", "Correlation type", "Strength", "Details"],
         "rows": rows},
        {"type": "p", "text": run.summary or ""},
    ]


def _sec_ai_summary(d: ReportData) -> list[dict]:
    # Verified findings are computed from stored records — never AI output.
    verified: list[str] = []
    for ev in d.evidence:
        verified.append(f"Evidence {ev.id} '{ev.original_filename}': "
                        f"SHA-256 {ev.sha256 or NA}")
    at_run = d.runs.get("anti_trace")
    if at_run and at_run.status == "executed":
        stats = at_run.stats
        verified.append(
            f"AntiTrace verified {stats.get('checked', 0)} file(s): "
            f"{stats.get('valid', 0)} intact, "
            f"{stats.get('mismatched', 0)} mismatched "
            f"(run #{at_run.id}, {_dt(at_run.finished_at)}).")
    elif at_run is None:
        verified.append("AntiTrace integrity verification: Not Executed.")
    verified.append(f"Timeline events recorded: {len(d.events)}.")

    # AI text — generated on demand with a hard timeout so a slow/unreachable
    # Gemini endpoint never blocks report generation. Failures are recorded
    # honestly as "Not Available".
    import concurrent.futures

    references = [{"id": ev.id, "filename": ev.original_filename,
                   "sha256": ev.sha256} for ev in d.evidence]
    ai: dict = {"summary": None, "ai_generated": False}
    try:
        from app.services import ai_service

        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            fut = pool.submit(
                ai_service.generate_investigation_summary,
                d.case.id, verified, references,
            )
            ai = fut.result(timeout=20)
    except concurrent.futures.TimeoutError:
        ai = {"summary": "AI service timed out after 20 seconds.",
              "ai_generated": False}
    except Exception as exc:
        ai = {"summary": f"AI summary generation failed: {exc}",
              "ai_generated": False}

    blocks: list[dict] = []
    if ai.get("ai_generated"):
        blocks.append({"type": "p", "text":
                       "Automated AI suggestion (unverified — requires "
                       "examiner confirmation, not a verified finding):"})
        blocks.append({"type": "p", "text": ai.get("summary") or NA})
    else:
        blocks.append({"type": "note", "tone": "warn", "text":
                       "AI Investigation Summary: Not Available — "
                       + (ai.get("summary")
                          or "the AI service is not configured for this "
                             "deployment.")
                       + " The verified findings below are unaffected."})
    blocks.append({"type": "ul", "label":
                   "Verified findings (computed from stored records — not AI-generated)",
                   "items": verified})
    return blocks


def _sec_module_status(d: ReportData) -> list[dict]:
    rows = []
    for module in module_runner.MODULES:
        run = d.runs.get(module)
        title = MODULE_TITLES[module]
        if run is None:
            rows.append([title, NOT_EXECUTED, NA, "No output stored",
                         "Not Available",
                         "Module has not been run for this case."])
        else:
            rows.append([
                title,
                _run_status_label(run),
                _dt(run.finished_at or run.started_at),
                run.summary or NA,
                "Available" if run.status == "executed" else "Not Available",
                run.error or ("—" if run.status == "executed" else NA),
            ])
    return [
        {"type": "table",
         "headers": ["Module", "Execution status", "Executed at",
                     "Processing result", "Output availability",
                     "Errors / limitations"],
         "rows": rows},
        {"type": "p", "text":
         "Only saved executions are shown. Re-run a module from its page to "
         "refresh the stored output; a regenerated draft picks the new "
         "results up automatically."},
    ]


def _sec_findings_conclusions(d: ReportData) -> list[dict]:
    confirmed: list[str] = []
    possible: list[str] = []

    at_run = d.runs.get("anti_trace")
    if at_run and at_run.status == "executed":
        for res in at_run.results:
            data = res.data
            if res.status == "ok":
                confirmed.append(
                    f"Evidence {res.evidence_id} '{res.label}': recorded and "
                    "re-computed hashes match — integrity confirmed "
                    f"(AntiTrace run #{at_run.id}).")
            elif res.status == "fail":
                possible.append(
                    f"Evidence {res.evidence_id} '{res.label}': "
                    f"{res.detail or 'verification failed'} "
                    f"(AntiTrace run #{at_run.id}) — requires examiner review.")
    fusion = d.runs.get("evidence_fusion")
    if fusion and fusion.status == "executed":
        for res in fusion.results[:20]:
            data = res.data
            if data.get("correlation_type") == "hash_match":
                confirmed.append(
                    f"{res.label}: identical SHA-256 — duplicate content "
                    f"confirmed (EvidenceFusion run #{fusion.id}).")
            else:
                possible.append(
                    f"{res.label}: {res.detail or 'shared attribute'} "
                    f"(EvidenceFusion run #{fusion.id}) — possible "
                    "relationship, interpretation requires examiner review.")
    tr = d.runs.get("threat_replay")
    if tr and tr.status == "executed" and d.events:
        span = f"{_dt(d.events[0].timestamp)} → {_dt(d.events[-1].timestamp)}"
        confirmed.append(
            f"Timeline: {len(d.events)} event(s) recorded between {span} "
            f"(ThreatReplay run #{tr.id}).")

    if not confirmed and not possible:
        confirmed.append("No forensic module outputs are saved for this case "
                         "— no findings can be stated (Not Executed).")

    blocks: list[dict] = []
    if confirmed:
        blocks.append({"type": "ul", "label": "Confirmed findings (traceable to stored evidence or analysis output)",
                       "items": confirmed})
    if possible:
        blocks.append({"type": "ul", "label": "Possible interpretations (NOT confirmed — examiner review required)",
                       "items": possible})
    blocks.append({"type": "p", "text":
                   f"Integrity observations: "
                   + (at_run.summary if at_run and at_run.status == "executed"
                      else "AntiTrace " + _run_status_label(at_run).lower() + ".")})
    blocks.append({"type": "p", "text":
                   f"Timeline observations: "
                   + (tr.summary if tr and tr.status == "executed"
                      else "ThreatReplay " + _run_status_label(tr).lower() + ".")})

    status = d.case.status
    if status in ("closed", "feedback_submitted", "report_ready"):
        conclusion = ("Examination of the stored evidence is complete for the "
                      "recorded scope; the conclusions above rest on the "
                      "confirmed findings listed.")
    elif status == "rejected":
        conclusion = ("The submission was rejected during administrative "
                      "review; no examination conclusions are drawn.")
    else:
        conclusion = ("The examination is in progress; conclusions are "
                      "preliminary and limited to the outputs saved so far.")
    blocks.append({"type": "p", "label": "Evidence-based conclusion",
                   "text": conclusion})
    return blocks


def _sec_recommendations(d: ReportData) -> list[dict]:
    recs: list[str] = []
    missing = [MODULE_TITLES[m] for m in module_runner.MODULES
               if m not in d.runs]
    if missing:
        recs.append("Run the module(s) with no saved output before finalising "
                    "conclusions: " + ", ".join(missing) + ".")
    at_run = d.runs.get("anti_trace")
    if at_run and at_run.status == "executed" and at_run.stats.get("mismatched"):
        recs.append("Re-examine the evidence items whose hashes mismatched and "
                    "confirm the chain of custody for those copies.")
    if at_run and at_run.status == "executed" and at_run.stats.get("missing_files"):
        recs.append("Restore the missing working copies from the original "
                    "acquisition and re-run AntiTrace.")
    if not d.events:
        recs.append("Record timeline events for the case so ThreatReplay can "
                    "reconstruct the sequence and map MITRE techniques.")
    if not d.evidence:
        recs.append("Attach the seized/submitted evidence items to the case "
                    "before examination.")
    if not recs:
        recs.append("Examiner review of the correlated evidence pairs and the "
                    "released report is recommended before closure.")
    recs.append("Preserve the original evidence read-only; all further "
                "processing must use working copies.")

    further: list[str] = []
    if missing:
        further.append("Complete the outstanding module executions listed above.")
    fusion = d.runs.get("evidence_fusion")
    if fusion and fusion.status == "executed" and fusion.stats.get("shared_attributes"):
        further.append("Validate the size-based (non-hash) correlations "
                       "against file provenance.")
    if not further:
        further.append("No further automated examination is pending; manual "
                       "examiner validation of findings is advised.")

    evidence_refs = [
        f"#{ev.id} {ev.original_filename} — SHA-256 {ev.sha256 or NA}"
        for ev in d.evidence
    ] or ["No evidence items recorded (Not Available)."]

    logs = [
        f"Analysis run #{run.id}: {MODULE_TITLES.get(run.module, run.module)} "
        f"= {run.status} at {_dt(run.finished_at or run.started_at)} "
        f"by {run.executor.username if run.executor else NA}"
        for run in d.run_list
    ] or ["No analysis runs recorded (Not Executed)."]

    return [
        {"type": "ul", "label": "Recommendations", "items": recs},
        {"type": "ul", "label": "Further examination requirements", "items": further},
        {"type": "ul", "label": "Supporting evidence references", "items": evidence_refs},
        {"type": "ul", "label": "Analysis logs", "items": logs},
        {"type": "p", "label": "Appendix / report notes", "text":
         f"Report RPT-{d.report.id:04d} v{d.report.version}, generated "
         f"{_dt(d.report.generated_at)} by "
         f"{d.report.generator.username if d.report.generator else NA}. "
         "Hashes are recorded in full in the evidence inventory. "
         "AI-generated content (section 12) is an automated suggestion and is "
         "never presented as a verified finding. This report is generated "
         "from saved system outputs only; missing data is marked "
         "'Not Available', 'Not Executed' or 'Not Applicable'."},
    ]
