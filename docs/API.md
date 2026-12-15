# API Reference — EvidenceFusion AI

Base URL (local): `http://127.0.0.1:8000`
Interactive docs: `http://127.0.0.1:8000/docs`

All mutating endpoints require a Bearer JWT (`Authorization: Bearer <token>`).
Obtain a token via `POST /auth/login`.

**Two roles only:** `admin` (full workspace) and `investigator` (own /
assigned / shared cases). The former `viewer` role was removed — any surviving
viewer row is re-homed as `investigator` by the startup migration. Per-case
authorization (`ensure_case_access`) is re-checked server-side on every
case/evidence/report request — never trusted from the UI.

---

## Auth

### POST /auth/register
Register a new user.
Body: `{ email, username, password }`
Response: `UserOut` — **role is always `investigator`**; any `role` sent by the
client (`viewer`, `admin`) is ignored. Administrator accounts are provisioned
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
List cases. Admin sees all; investigator sees owned + assigned + shared only.
Response: `CaseOut[]`

### GET /cases/{id}
Get a case — admin, owner, assigned investigator or explicitly shared user.
Anyone else → `403`. Response: `CaseOut`

### PATCH /cases/{id}
Update own case fields (title/description…). Owner or admin.
Response: `CaseOut`

### POST /cases/{id}/review
**Admin only.** Review a queued submission.
Body: `{ decision: "accept" | "reject" | "request_info", case_number?,
review_note? }` — `accept` assigns a **unique** case number (duplicate → `409`)
and moves the case to `accepted`; `reject` → `rejected`;
`request_info` → `additional_info_required` (investigator answers via
`/respond`). Response: `CaseOut`

### POST /cases/{id}/respond
**Owner only.** Answer an `additional_info_required` request.
Body: `{ response_note }` — returns the case to `pending_review`.
Response: `CaseOut`

### POST /cases/{id}/status
**Admin only.** Set any of the 10 lifecycle statuses.
Body: `{ status }` (invalid value → `400`). Response: `CaseOut`

### POST /cases/{id}/assign
**Admin only.** Assign / unassign an investigator.
Body: `{ user_id }` (or `null` to clear) → creates a `CaseAssignment` row,
notifies the investigator, grants them access. Response: `CaseOut`

### POST /cases/{id}/share
**Admin only.** Explicitly share the case with another investigator
(recorded in DB + audit log). Body: `{ user_id }`. Response: `CaseOut`

### DELETE /cases/{id}/share/{user_id}
**Admin only.** Revoke a shared grant. Response: `CaseOut`

---

## Evidence

All evidence endpoints run through `ensure_case_access` — admin, owner,
assigned or shared, otherwise `403` (also for downloads and content reads).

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

## Audit — **admin only** (investigator → 403)

### GET /audit/
List recent audit log entries.
Response: `AuditLogOut[]`

---

## Reports (final investigation reports)

Uploaded by the admin per case; immutable versions (each upload = new version).

### POST /cases/{case_id}/reports
**Admin only.** Upload/replace the final report for a case.
Form-data: `file` (pdf/doc/docx/txt/rtf/md/xlsx/csv/zip, max 500 MB),
`title`, `notes?`
Sets the case status to `report_ready` (unless `closed`) and notifies case
participants. Response: `ReportOut`

### GET /cases/{case_id}/reports
List reports for a case (case access required). Response: `ReportOut[]`

### GET /reports/
**Admin only.** List every report across all cases. Response: `ReportOut[]`

### GET /reports/mine
List reports on cases the caller can access (investigator view).
Response: `ReportOut[]`

### GET /reports/{report_id}
Report metadata — case access required. Response: `ReportOut`

### GET /reports/{report_id}/download
Download the report file — case access required (strangers → `403`).
Response: file stream (`Content-Disposition: attachment`)

---

## Feedback

Stored in their own table — feedback never modifies evidence or a report.
Allowed only when the case status is `report_ready` or `feedback_submitted`,
and never from an admin account.

### POST /cases/{case_id}/feedback
**Investigator (case participant).** File feedback on the report.
Body: `{ category, description, remarks? }`
Response: `FeedbackOut`

### GET /cases/{case_id}/feedback
List the feedback thread for a case (case access required).
Response: `FeedbackOut[]`

### GET /feedback/
**Admin only.** All feedback across all cases. Response: `FeedbackOut[]`

### GET /feedback/mine
Feedback the caller filed. Response: `FeedbackOut[]`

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
Enable/disable an account or switch role between `admin` and `investigator`
(the `viewer` role no longer exists → 400). Last-active-admin guards apply.
Body: `{ role?, is_active? }`. Response: `AdminUserOut`

---

## Schemas (summary)

**UserOut**: id, email, username, role, is_active
**CaseOut**: id, case_number, submission_ref, title, description, status, owner_id, owner_username, assigned_to, assigned_username, shared_with_ids[], nature_of_investigation, investigation_request, case_details, remarks, submitted_at, reviewed_by, review_note, reviewed_at, response_note, responded_at, created_at
**SubmissionOut**: case (CaseOut), submission_ref, evidence_ingested, evidence_failed[]
**ReportOut**: id, case_id, title, version, original_filename, stored_filename, file_size, mime_type, sha256, notes, uploaded_by, created_at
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
- `400` — validation / bad request (incl. removed `viewer` login, invalid status)
- `401` — unauthenticated (invalid or missing token)
- `403` — insufficient permissions (RBAC or case-access denial)
- `404` — resource not found (also used for other users' notifications)
- `409` — conflict (duplicate case number on accept)
- `410` — evidence content no longer available (purged working copy)
