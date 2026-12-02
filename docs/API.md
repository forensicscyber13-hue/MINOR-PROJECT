# API Reference — EvidenceFusion AI

Base URL (local): `http://127.0.0.1:8000`
Interactive docs: `http://127.0.0.1:8000/docs`

All mutating endpoints require a Bearer JWT (`Authorization: Bearer <token>`).
Obtain a token via `POST /auth/login`.

---

## Auth

### POST /auth/register
Register a new user.
Body: `{ email, username, password }`
Response: `UserOut`

### POST /auth/login
Login and receive a JWT.
Body: `{ username, password }`
Response: `{ access_token, token_type: "bearer" }`

### GET /auth/me
Get current authenticated user.
Response: `UserOut`

---

## Cases

### POST /cases/
Create a case.
Body: `{ case_number, title, description? }`
Response: `CaseOut`

### GET /cases/
List cases (admins see all; others see owned).
Response: `CaseOut[]`

### GET /cases/{id}
Get a case (owner or admin only).
Response: `CaseOut`

---

## Evidence

### POST /evidence/{case_id}/upload
Upload evidence as a forensic working copy. Original file is not modified.
Form-data: `file`
Computes SHA-256 + SHA-512, extracts safe metadata, records chain of custody.
Response: `EvidenceUploadResponse`

### GET /evidence/{case_id}
List evidence items for a case.
Response: `EvidenceOut[]`

### POST /evidence/{case_id}/correlate
Run auto-correlation (hash matching) across evidence in a case.
Response: `{ correlations_created: n }`

---

## AntiTrace

### GET /anti-trace/{evidence_id}/verify
Re-compute hashes of the stored working copy and compare to stored values.
Response: `IntegrityVerifyOut` (`integrity_valid`, `anomaly_detected`, details)

### GET /anti-trace/case/{case_id}/verify-all
Verify integrity of all evidence in a case.
Response: `{ case_id, results: IntegrityVerifyOut[] }`

---

## ThreatReplay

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

## Investigation

### GET /investigation/case/{case_id}/summary
Get AI-assisted investigation summary.
Returns verified findings + an AI-generated narrative (clearly separated).
Response: `InvestigationSummaryOut` (`summary`, `ai_generated`, `verified_findings`, `references`)

---

## Audit

### GET /audit/
List recent audit log entries (admin/investigator).
Response: `AuditLogOut[]`

---

## Schemas (summary)

**UserOut**: id, email, username, role, is_active
**CaseOut**: id, case_number, title, description, status, owner_id, created_at
**EvidenceOut**: id, case_id, original_filename, stored_filename, file_size, mime_type, sha256, sha512, uploaded_at
**IntegrityVerifyOut**: evidence_id, original_filename, stored_sha256/sha512, computed_sha256/sha512, integrity_valid, anomaly_detected, details
**EventOut**: id, case_id, evidence_id?, timestamp, event_type, source?, description?, mitre_technique?, mitre_tactic?, confidence
**InvestigationSummaryOut**: case_id, summary, ai_generated, verified_findings[], references[]
**AuditLogOut**: id, user_id?, action, resource_type?, resource_id?, details?, created_at

---

## Error Responses
- `400` — validation / bad request
- `401` — unauthenticated (invalid or missing token)
- `403` — insufficient permissions (RBAC)
- `404` — resource not found
