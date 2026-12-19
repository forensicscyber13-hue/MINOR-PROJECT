# API Reference — EvidenceFusion AI

Base URL (local): `http://127.0.0.1:8000`
Interactive docs: `http://127.0.0.1:8000/docs`

All mutating endpoints require a Bearer JWT (`Authorization: Bearer <token>`).
Obtain a token via `POST /auth/login`.

**Two roles only:** `admin` (full workspace) and `investigator`. An
investigator gets access to a case **only through an explicit
Administrator-created assignment** (`CaseAssignment`: case, investigator,
assigned-by admin, timestamp, active status, permissions) — submitting a
case grants zero access, and IDs are never authorization tokens. Per-case
authorization (`ensure_case_access`) is re-checked server-side on every
case/evidence/report request — never trusted from the UI.

---

## Auth

### POST /auth/register
Register a new user.
Body: `{ email, username, password }`
Response: `UserOut` — **role is always `investigator`**; any `role` sent by the
client is ignored. Administrator accounts are provisioned
via `PATCH /users/{id}` by an admin.

### POST /auth/login
Login and receive a JWT.
Body: `{ username, password }`
Response: `{ access_token, token_type: "bearer" }`

### GET /auth/me
Get current authenticated user.
Response: `UserOut`

---

## Cases

Case lifecycle statuses (10): `submitted`, `pending_review`, `accepted`,
`rejected`, `additional_info_required`, `under_examination`,
`report_in_progress`, `report_ready`, `feedback_submitted`, `closed`.

### POST /cases/
**Admin only.** Create a case directly (starts as `accepted`).
Body: `{ case_number, title, description? }`
Response: `CaseOut`

### POST /cases/submit
**Investigator only.** Submit a new case through the review queue.
Form-data: `title`, `description`, `nature_of_investigation`,
`investigation_request`, `case_details`, `remarks`, `evidence` (file, optional)
Response: `{ case: CaseOut, submission_ref: "SUB-YYYYMMDD-XXXXXX",
evidence_ingested: n, evidence_failed: [...] }` — status starts as
`pending_review` (Pending Admin Review). Uploads are size-capped and
extension-validated before ingest.

### GET /cases/
List cases. Admin sees all; an investigator sees **only cases with an
active assignment to them** (not their own submissions, not other
investigators' cases).
Response: `CaseOut[]`

### GET /cases/{id}
Get a case — admin or an investigator with an **active assignment** for
this exact case. Anyone else (including the submitter before assignment)
→ `403` with a generic detail that leaks no case data. Response: `CaseOut`

### GET /cases/{id}/detail
Single-request aggregate for the case detail page (`/cases/:id`): `case`,
`evidence`, `analyses` (latest run per module), `reports` (every version,
role-filtered), `feedback`, a merged `activity` feed (audit + assignment +
analysis + report + feedback events, newest first), `counts`, plus computed
`report_status` (`not_generated|draft|pending_approval|approved|released|
rejected`) and `analysis_status` (`not_run|executed|partial|failed`).
Same access rule as `GET /cases/{id}` (admin or active assignment).
Response: `CaseDetailOut`

### GET /cases/submissions/mine
The caller's OWN submissions — a tracking view for the submission
workflow, not case access: ref, status, review/response dialogue and
timestamps plus `assigned` / `assigned_to_me` booleans. Never contains
case content, evidence, reports, feedback, identities or admin notes;
filtered by `owner_id` (other users' submissions are never listed).
Response: `SubmissionTrackingOut[]`

### PATCH /cases/{id}
**Admin only.** Update case fields (title/description/status…).
Response: `CaseOut`

### POST /cases/{id}/review
**Admin only.** Review a queued submission.
Body: `{ decision: "accept" | "reject" | "request_info", case_number?,
review_note? }` — `accept` assigns a **unique** case number (duplicate → `409`)
and moves the case to `accepted`; `reject` → `rejected`;
`request_info` → `additional_info_required` (investigator answers via
`/respond`). Response: `CaseOut`

### POST /cases/{id}/respond
**Owner only** (submission dialogue — no case access is granted). Answer
an `additional_info_required` request.
Body: `{ response_note }` — returns the case to `pending_review`.
Response: `SubmissionTrackingOut` (tracking view, not `CaseOut`)

### POST /cases/{id}/status
**Admin only.** Set any of the 10 lifecycle statuses.
Body: `{ status }` (invalid value → `400`). Response: `CaseOut`

### POST /cases/{id}/assign
**Admin only.** Assign / reassign / unassign an investigator.
Body: `{ user_id }` (or `null` to clear) → creates or renews an active
`CaseAssignment` record (case, investigator, assigned-by admin, timestamp,
`status='active'`, `permissions='full'`); a previous primary assignment is
revoked first (revoke-not-delete). Notifies the investigator and grants
them access. Only an authenticated admin can call this. Response: `CaseOut`

### POST /cases/{id}/share
**Admin only.** Add another investigator as an additional active assignee
(recorded as a `CaseAssignment` row + audit entry; the submitting owner
cannot be a share target — they gain access only via `/assign`).
Body: `{ user_id }`. Response: `CaseOut`

### DELETE /cases/{id}/share/{user_id}
**Admin only.** Revoke an assignment immediately (the row is kept with
`status='revoked'`, `revoked_at`, `revoked_by` — never deleted): all access
paths (list, case, evidence, downloads, reports/feedback listings) close at
once while audit logs and feedback are preserved. The investigator's
notification list is re-filtered by current access, so case notifications
for the revoked case disappear immediately (the revocation notice itself
remains). Writes a revocation audit entry and notifies the investigator.
Response: `CaseOut`

---

## Assignment & Access Management (Administrator only)

The single dashboard section (`/access-management` in the UI) that owns
every case permission. Nothing is predefined: each grant, revocation,
re-assignment and transfer is made explicitly by the Administrator and
recorded. Investigators calling these endpoints receive `403`; anonymous
callers `401`.

### GET /assignments/history
**Admin only.** The complete, append-only assignment history: every
`assigned`, `granted`, `revoked`, `transferred` and `modified` action with
`admin_id`, `investigator_id`, `case_id`, action, note and `created_at`
timestamp (rows are never updated or deleted; matching `audit_logs` rows
are written for each action).
Query params (optional): `case_id`, `investigator_id`, `limit` (≤1000).
Response: `AssignmentEventOut[]`

### POST /assignments/transfer
**Admin only.** Move an existing access grant from one investigator to
another in one atomic action (revoke + grant commit together): the losing
investigator is blocked immediately, the gaining investigator receives the
same single-source-of-truth assignment, `assigned_to` follows the primary
when applicable, history events (`revoked` + `transferred`) and a
`transfer_case` audit entry are written, and both investigators are
notified.
Body: `{ case_id, from_user_id, to_user_id }`
Errors: `400` same investigator or non-investigator role, `404` missing
case/user or source has no active access, `409` target already has access.
Response: `CaseOut`

---

## Evidence

All evidence endpoints run through `ensure_case_access` — admin or an
active assignment for that exact case/user, otherwise `403` (also for
uploads, downloads and content reads; access is checked before any file is
staged or served).

### POST /evidence/{case_id}/upload
Upload evidence as a forensic working copy. Original file is not modified.
Form-data: `file`
Computes SHA-256 + SHA-512, extracts safe metadata, records chain of custody.
Extension + size validated before staging. Response: `EvidenceUploadResponse`

### GET /evidence/{case_id}
List evidence items for a case (case access required).
Response: `EvidenceOut[]`

### POST /evidence/{case_id}/correlate
**Admin only.** Run auto-correlation (hash matching) across evidence in a case.
Response: `{ correlations_created: n }`

### GET /evidence/{case_id}/correlations
**Admin only.** List correlation links for a case.
Response: `CorrelationOut[]`

---

## AntiTrace — **admin only** (investigator → 403)

### GET /anti-trace/{evidence_id}/verify
Re-compute hashes of the stored working copy and compare to stored values.
Response: `IntegrityVerifyOut` (`integrity_valid`, `anomaly_detected`, details)

### GET /anti-trace/case/{case_id}/verify-all
Verify integrity of all evidence in a case.
Response: `{ case_id, results: IntegrityVerifyOut[] }`

---

## ThreatReplay — **admin only** (investigator → 403)

### POST /threat-replay/events
Add a timeline event.
Body: `EventCreate` (`case_id, evidence_id?, timestamp, event_type, source?, description?, mitre_technique?, mitre_tactic?, confidence?`)
Response: `EventOut`

### GET /threat-replay/case/{case_id}/timeline
Get ordered timeline for a case.
Response: `{ case_id, total_events, events: EventOut[] }`

### GET /threat-replay/case/{case_id}/mitre
Get MITRE ATT&CK mapping for a case.
Response: `{ case_id, techniques: { <technique_id>: { technique, technique_name, tactic, events[] } } }`

---

## Investigation — **admin only** (investigator → 403)

### GET /investigation/case/{case_id}/summary
Get AI-assisted investigation summary.
Returns verified findings + an AI-generated narrative (clearly separated).
Response: `InvestigationSummaryOut` (`summary`, `ai_generated`, `verified_findings`, `references`)

---

## Analysis Runs (persisted forensic module executions)

All three engines record every execution against the case as an
`AnalysisRun` with per-item `AnalysisResult` rows — the report generator
reads **only these saved rows**, never a live re-run. Status is decided
server-side and reported honestly: `executed`, `failed` (unexpected error
or unreadable stored file) or `not_applicable` (e.g. AntiTrace with no
evidence, EvidenceFusion with fewer than two items, ThreatReplay with no
timeline events).

### POST /cases/{case_id}/analyses/{module}
**Admin only** (investigator → 403). Execute a module for a case and
persist the run + results.
`module`: `evidence_fusion` | `anti_trace` | `threat_replay`
Response: `AnalysisRunOut`

### GET /cases/{case_id}/analyses
List persisted runs for a case (case access required). Response: `AnalysisRunOut[]`

### GET /analyses/{run_id}
One persisted run with its results (case access required). Response: `AnalysisRunOut`

---

## Dashboard

### GET /dashboard/stats
Exactly eight role-scoped counters, all computed from the database
(never from frontend state):
- **admin** — Total Cases · Awaiting Review · Under Examination · Evidence
  Items · Reports Released · Awaiting Approval · Active Assignments ·
  Analysis Runs Executed
- **investigator** — My Cases · Evidence Items · Released Reports ·
  Awaiting My Feedback · Feedback Filed · Analysis Runs · Unread
  Notifications · My Submissions In Review (all scoped to their assigned
  cases)
Response: `DashboardStatsOut` (`role`, `counters: [{key, label, value}]`)

---

## Audit — **admin only** (investigator → 403)

### GET /audit/
List recent audit log entries.
Response: `AuditLogOut[]`

---

## Reports (uploaded files + generated 15-section reports)

One table, two kinds (`kind`):

- **`upload`** — a PDF/DOCX/TXT/… file uploaded by the admin; **released on
  upload**; immutable versions (each upload = a new version); never enters
  the approval workflow (workflow endpoints → `409`).
- **`generated`** — the platform's 15-section forensic report, built
  **only from saved rows** (case record, evidence hashes/metadata,
  persisted analysis runs/results, assignment history, audit records,
  workflow timestamps). Walks the approval workflow below.

**Visibility:** an investigator sees a report only with an active
assignment for its case **and** `status == "released"`; admins see all.
Downloads stream through the same server-side check — an unassigned
case's report is unreachable even if its id is known. Drafts are
Administrator-only and generate notifications for admins, never investigators.

### The 15 sections (fixed order)
1 Case Identification · 2 Executive Summary · 3 Investigation Request &
Scope · 4 Evidence Inventory · 5 Chain of Custody · 6 Methodology & Tools ·
7 Evidence Examination Findings · 8 Integrity / AntiTrace Verification ·
9 Threat Timeline Reconstruction · 10 MITRE ATT&CK Mapping · 11 Evidence
Correlation Analysis · 12 AI Investigation Summary (AI suggestions
explicitly labelled as unverified) · 13 Module Execution Status · 14
Findings & Conclusions (confirmed vs interpreted) · 15 Recommendations &
Appendix. Missing inputs render as **"Not Executed" / "Not Available" /
"Not Applicable"** — the generator never invents data. Sections are stored
as an ordered block list (`kv|p|ul|table|note`) rendered identically by
the web preview and the PDF.

### Generated-report workflow (all Administrator-only)
```text
 draft ──submit-for-approval──► pending_approval ──approve──► approved ──release──► RELEASED
   ▲                                  │
   └────────── reject (reason) ◄─────┘        (regenerate refreshes a draft in place;
                                               after release the next generate makes v+1)
```
Case submission never auto-completes a case; `release` moves the case to
`report_ready` (a `closed` case stays `closed`) and notifies case
participants. Invalid transitions → `409`.

### POST /cases/{case_id}/reports/generate
**Admin only.** Build the 15-section report from saved data, render the
PDF (`{token}_Forensic_Report_v{n}.pdf`, sha256/sha512 recorded) and
return it as a **draft**. If the newest report is an unreleased draft (or
a rejected draft) it is refreshed **in place** ("Regenerate Draft");
otherwise a **new version** is created so released history is preserved.
Errors: `404` missing case, `409` rejected case.
Body (optional): `{ title?, notes? }` → Response: `ReportDetailOut`
(metadata + `sections[]`)

### POST /reports/{report_id}/submit-for-approval
**Admin only.** `draft|rejected` → `pending_approval`. Body: `{ note? }`
Response: `ReportDetailOut`

### POST /reports/{report_id}/approve
**Admin only.** `pending_approval` → `approved` (records approver +
timestamp). Body: `{ note? }` Response: `ReportDetailOut`

### POST /reports/{report_id}/reject
**Admin only.** `pending_approval` → `rejected` (reason **required** →
`400` otherwise; the rejection stays recorded on the report).
Body: `{ note }` Response: `ReportDetailOut`

### POST /reports/{report_id}/release
**Admin only.** `approved` → `released`: assigned investigators may now
preview, download the PDF and file feedback; the case becomes
`report_ready`; participants are notified. Body: `{ note? }`
Response: `ReportDetailOut`

### GET /cases/{case_id}/reports
List reports for a case (active assignment or admin required; an
investigator's list contains only `released` reports). Response: `ReportOut[]`

### GET /reports/
**Admin only.** List every report across all cases. Response: `ReportOut[]`

### GET /reports/mine
Reports **released** on cases the caller is actively assigned to
(investigator view). Response: `ReportOut[]`

### GET /reports/{report_id}
Report metadata — active assignment or admin required, and for an
investigator the report must be `released` (otherwise `403`/`404`).
Generated reports additionally return their full `sections[]`.
Response: `ReportDetailOut` (list endpoints above return metadata-only
`ReportOut[]`)

### GET /reports/{report_id}/download
Download the report file — same access rule as `GET /reports/{id}`
(unassigned owner, strangers, unreleased drafts → `403`).
Response: file stream (`Content-Disposition: attachment`)

### POST /cases/{case_id}/reports
**Admin only.** Upload/replace the final report file — investigators can
never upload or release one (`403`). Form-data: `file`
(pdf/doc/docx/txt/rtf/md/xlsx/csv/zip, max 500 MB), `title`, `notes?`.
Uploaded reports are `kind='upload'`, `status='released'` from the start,
set the case to `report_ready` (unless `closed`) and notify case
participants. Response: `ReportOut`

---

## Feedback

Stored in their own table — feedback never modifies evidence or a report.
Allowed only when the case status is `report_ready` or `feedback_submitted`
**and** the latest report is `released` by the Administrator
(`409` when no released report exists; drafts / pending / approved-but-
unreleased versions are never open for feedback), and never from an admin
account.

### POST /cases/{case_id}/feedback
**Investigator with an active assignment** (unassigned owner → `403`).
File feedback on the report.
Body: `{ category, description, remarks? }`
Response: `FeedbackOut`

### GET /cases/{case_id}/feedback
List the feedback thread for a case (active assignment or admin required).
Response: `FeedbackOut[]`

### GET /feedback/
**Admin only.** All feedback across all cases (preserved even after an
assignment is revoked). Response: `FeedbackOut[]`

### GET /feedback/mine
Feedback the caller filed on cases they are **actively assigned to**.
Response: `FeedbackOut[]`

### POST /feedback/{feedback_id}/respond
**Admin only.** Respond to feedback (or attach a revised report separately).
Body: `{ response }`. Response: `FeedbackOut`

---

## Notifications

### GET /notifications/
Caller's own notifications. Response: `NotificationOut[]`

### POST /notifications/{notification_id}/read
Mark one of the caller's notifications read (others → 404).
Response: `NotificationOut`

### POST /notifications/read-all
Mark all of the caller's notifications read.
Response: `{ updated: n }`

---

## User management — **admin only**

### GET /users/
List all accounts (id, username, email, role, is_active, case counts).
Response: `AdminUserOut[]`

### PATCH /users/{user_id}
Enable/disable an account or switch role between `admin` and `investigator`.
Last-active-admin guards apply.
Body: `{ role?, is_active? }`. Response: `AdminUserOut`

---

## Schemas (summary)

**UserOut**: id, email, username, role, is_active
**CaseOut**: id, case_number, submission_ref, title, description, status, owner_id, owner_username, assigned_to, assigned_username, shared_with_ids[] (additional active assignees), nature_of_investigation, investigation_request, case_details, remarks, submitted_at, reviewed_by, review_note, reviewed_at, response_note, responded_at, evidence_count, report_status (`not_generated|draft|pending_approval|approved|released|rejected`), analysis_status (`not_run|executed|partial|failed`), created_at
**SubmissionTrackingOut**: id, submission_ref, case_number, title, status, submitted_at, created_at, review_note, reviewed_at, response_note, responded_at, assigned, assigned_to_me
**SubmissionOut**: case (CaseOut), submission_ref, evidence_ingested, evidence_failed[]
**CaseDetailOut**: case (CaseOut), evidence[], analyses[] (latest run/module), reports[], feedback[], activity[] ({at, kind, action, actor, detail}), counts{}, report_status, analysis_status
**ReportOut**: id, case_id, case_number, case_title, title, notes, version, kind (`upload|generated`), status (`draft|pending_approval|approved|released|rejected`), original_filename, file_size, mime_type, sha256, sha512, uploaded_by, uploader_username, generated_at/by, approved_at/by, released_at/by, approval_note, regeneration_count, created_at
**ReportDetailOut**: ReportOut + `sections[]` (`{id, title, blocks[]}` with typed blocks `kv|p|ul|table|note`)
**AnalysisRunOut**: id, case_id, module (`evidence_fusion|anti_trace|threat_replay`), status (`executed|failed|not_applicable`), summary, stats{}, error?, executed_by_username?, started_at?, finished_at?, created_at, results[] (`{id, run_id, evidence_filename?, label, detail?, status: ok|warn|fail|na, data{}, created_at}`)
**DashboardStatsOut**: role, counters[] (`{key, label, value}` — exactly 8)
**FeedbackOut**: id, case_id, investigator_id, investigator_username, category, description, remarks, response, responded_at, created_at
**NotificationOut**: id, user_id, case_id, kind, title, body, is_read, created_at
**AdminUserOut**: id, username, email, role, is_active, is_verified, cases_owned, cases_assigned, created_at
**EvidenceOut**: id, case_id, original_filename, stored_filename, file_size, mime_type, sha256, sha512, uploaded_at
**IntegrityVerifyOut**: evidence_id, original_filename, stored_sha256/sha512, computed_sha256/sha512, integrity_valid, anomaly_detected, details
**EventOut**: id, case_id, evidence_id?, timestamp, event_type, source?, description?, mitre_technique?, mitre_tactic?, confidence
**InvestigationSummaryOut**: case_id, summary, ai_generated, verified_findings[], references[]
**AuditLogOut**: id, user_id?, action, resource_type?, resource_id?, details?, created_at

---

## Error Responses
- `400` — validation / bad request (incl. invalid login credentials, invalid status)
- `401` — unauthenticated (invalid or missing token)
- `403` — access denied (RBAC or case-access denial)
- `404` — resource not found (also used for other users' notifications)
- `409` — conflict (duplicate case number on accept)
- `410` — evidence content no longer available (purged working copy)
