# Testing — EvidenceFusion AI

## Manual Test Procedure

### 1. Start the services
- Backend: `uvicorn app.main:app --host 127.0.0.1 --port 8000`
- Frontend: `npm run dev` (or single-origin via backend :8000)

### 2. Authentication
- [ ] Login with a locally seeded account (see `backend/app/main.py` → `seed_default_users`) → receives JWT
- [ ] Registering with a client-supplied `role` (e.g. `"admin"`) → account is created as `investigator`
- [ ] Invalid credentials → 400
- [ ] Expired/missing token on protected route → 401

### 3. Cases
- [ ] Administrator: create a case → appears in case list with status `accepted`
- [ ] Investigator: submit a case → receives a unique `SUB-…` reference, status `pending_review`
- [ ] Investigator sees **only cases the Administrator explicitly assigned to them** — their own submissions, other investigators' cases and unassigned cases are hidden (direct access → 403); the tracking view (`/submit-case`) shows their submissions' status only, never case content
- [ ] Administrator accepts a submission with a unique case number → duplicate number → 409
- [ ] Administrator can set any of the 10 lifecycle statuses; invalid status → 400

### 4. Evidence (EvidenceFusion engine)
- [ ] Upload a file → stored as working copy, SHA-256 + SHA-512 computed
- [ ] Original file remains unchanged
- [ ] Evidence appears in case evidence list with hashes
- [ ] Run correlation → hash-match links created

### 5. Integrity (AntiTrace engine)
- [ ] Verify integrity → `integrity_valid: true`, stored hashes == computed hashes
- [ ] Tamper with the stored copy manually → verify returns `integrity_valid: false`
- [ ] Metadata anomalies flagged (e.g., 0-byte file, impossible timestamps)

### 6. Timeline (ThreatReplay engine)
- [ ] Add events with timestamps → appear in chronological order
- [ ] Assign MITRE technique (e.g., T1071) → appears in MITRE mapping with tactic
- [ ] Timeline chart renders events

### 7. Investigation
- [ ] Open investigation summary → verified findings listed (hashes, integrity)
- [ ] Without `GEMINI_API_KEY`: summary reports "AI unavailable" (graceful degradation)
- [ ] With `GEMINI_API_KEY`: AI summary generated and labeled `ai_generated: true`

### 8. Audit
- [ ] Open audit log → entries for upload, verify, event-add, summary visible
- [ ] Administrator only (investigator → 403); the full trail is an Admin module

### 9. Reports, feedback & notifications
- [ ] Admin uploads a final report (PDF/DOCX/TXT/…) → case becomes `report_ready`, participants notified
- [ ] Report file type outside the allow-list (e.g. `.html`) → 400; oversized file → 400
- [ ] Investigator on the case downloads the report; an unrelated investigator → 403
- [ ] Each re-upload creates a new immutable version (`v1`, `v2`, …)
- [ ] Admin **generates** a report from saved module outputs → draft with the 15
  fixed sections in order; missing outputs render as "Not Executed" /
  "Not Available" / "Not Applicable" — never invented data; the AI section
  labels its text as unverified
- [ ] Workflow (admin only): draft → Submit for Approval → Approve → Release;
  Reject (reason required) returns it to draft; invalid transitions → 409;
  uploaded reports never enter the workflow (409)
- [ ] Released report: assigned investigator previews all 15 sections and
  downloads `{token}_Forensic_Report_v{n}.pdf`; unassigned investigator →
  403 on API **and** "Report unavailable" on a direct URL (no section
  content leaked)
- [ ] Regenerating while still a draft refreshes it in place; generating
  after release creates the next version and the old version stays listed
- [ ] Investigator files feedback only while the case is `report_ready` /
  `feedback_submitted` **and** the latest report is `released` → stored in
  its own table (report version unchanged)
- [ ] Admin responds to feedback → visible to the filing investigator
- [ ] Assignment grants access (investigator now sees case + evidence + notifications); revoke removes it **immediately** (list, downloads and evidence all 403) while audit log and feedback are preserved
- [ ] Notifications: mark one / mark all read — only ever the caller's own rows

### 10. Admin ↔ Investigator workflow (automated)
- `python _smoke/workflow_api_test.py` — **55 API checks** against a local
  uvicorn on a fresh DB: submission → request-info → respond (owner
  tracking view, no case content) → accept (duplicate case number 409),
  cross-investigator denials (403 on case, evidence and report APIs) and
  unassigned-owner denials (403 on case GET, report download, feedback and
  upload), admin-only engines/audit/users gates, forced
  `investigator` registration role, report upload/download authorization,
  feedback rules, notifications, upload validation and review-queue guards.
- `node _smoke/workflow_ui_test.js` — **16 browser checks** (2 investigator
  accounts + 1 admin) against the production bundle via `local_serve.py`:
  registration without a role choice, rejected unknown login, role-split
  navigation, submit with
  evidence → `SUB-…` reference, review round-trip from the **My
  Submissions tracking view** (status + review dialogue only), unique case
  number with 409, cross-access denial, assignment + notification,
  evidence access when assigned, case detail as a real route
  (`/cases/:id` with workflow + assignment controls), engine gating,
  report download by the
  **assigned** investigator (unassigned owner denied), feedback round-trip
  (filed by the assigned investigator; owner sees nothing),
  notifications mark-all-read and the 10-status lifecycle on both dashboards.

### 11. Assignment-only access control (automated, mandatory)
- `python _smoke/assignment_access_test.py` — the **3-account, 14-scenario
  security suite** (admin + investigator A `sec_a` + investigator B
  `sec_b`, fresh local DB, never runs against live):
  1. submit → **no access** until the admin assigns (list hidden, case/
     evidence/reports 403, generic 403 detail, tracking view only)
  2. A assigned → A accesses case + evidence + tracking shows `assigned_to_me`
  3. B cannot reach or **discover** A's case (list, search, direct GET,
     evidence, reports, feedback, my-reports/my-feedback/submissions)
  4. B assigned to B's own case → B sees B only
  5. A cannot access B's case
  6. no unassigned report/evidence access (admin release required;
     investigator cannot upload/release reports)
  7. **revocation blocks immediately** (list/case/evidence/report/
     feedback all 403; audit entry + notification; feedback preserved)
  8. **tampered ids/URLs never bypass** (cross-case swaps, missing → 404,
     malformed → 422/404, privilege endpoints 403, self-grant attempt fails)
  9. admin keeps full access (all cases, evidence, reports, feedback,
     audit, users)
  10. assignment lifecycle is **admin-only** (investigator/anonymous
      assign/share/revoke/review/status → 403/401; re-assignment restores
      access; audit holds `assign_case` + `unshare_case`)
  11. **complete assignment history** — `/assignments/history` returns
      every action with admin + investigator + case ids and timestamps
      (assigned/revoked/modified recorded; case & investigator filters;
      investigators/anonymous → 403/401)
  12. **transfer access between investigators** — atomic revoke+grant
      (loser blocked immediately, gainer gains), `transferred`/`revoked`
      history events + `transfer_case` audit entry + notifications to
      both parties; validations 400 (same investigator), 404 (non-holder
      source / unassigned case), 409 (target already has access);
      investigators/anonymous → 403/401
  13. **default-deny seeding, notification & search isolation** — the
      seeded demo cases start **unassigned** (never auto-granted);
      grant notices vanish from an investigator's notifications the
      moment access is revoked (revocation notice survives); search
      parameters never widen results beyond the caller's authorized set
  14. **feedback gated on an Administrator-released report** — 409 with
      no released report (even if status is forced to `report_ready`),
      404 for another case's report, accepted only after the admin
      uploads/releases the report
- `python _smoke/live_assignments_check.py` — the **read-only live gate**
  (runs against production, never mutates): history admin-200 /
  investigator-403 / anonymous-401, transfer reject-only probes
  (400 same-investigator as JSON, 403/401 for non-admins), the seeded
  demo cases start unassigned (investigator lists exclude them, admin sees
  zero holders), unassigned case/evidence/feedback → 403.

### 12. 15-section report system (automated)
- `python _smoke/report_system_test.py` — **66 API checks** against a local
  uvicorn on a fresh DB: submit → accept → assign → run all three modules;
  generation reads **only saved outputs**; the 15 sections in the exact
  order; honest placeholders ("Not Applicable" for a module with no
  events, "Not Available" for a missing AI summary); the full state
  machine draft → submit-for-approval → approve → release with invalid
  transitions 409 and reject-requires-note 400; regenerate-in-place while
  a draft vs a **new version after release** with version history kept;
  PDF download with recorded sha256; dashboard counters role-scoped;
  `/cases/{id}/detail` aggregate; feedback gated on a released report;
  IDOR: an unassigned investigator gets 403/404 on report detail,
  download, case detail and analyses; revocation closes every report path
  immediately while audit + feedback survive.
  > ⚠️ **`TARGET` defaults to the live deployment** — always set
  > `$env:TARGET="http://127.0.0.1:8005"` for local runs.
- `node _smoke/report_ui_test.js` — **10 browser checks** against the
  production bundle (`frontend/dist-test` via `local_serve.py`): the
  dashboard renders all 8 admin counters; the case table has the required
  columns with working search + status filter; the case detail route
  `/cases/:id` shows 5 tabs, 2 evidence items with hashes and 3 module
  runs with honest statuses; Generate Report modal → `/reports/:id`;
  exactly 15 section headers in order with the "Not Applicable"
  placeholder and the AI disclaimer; workflow transitions update the
  status badge and disappear after release; the reports list shows
  status/kind/version; the assigned investigator previews all 15 sections
  and downloads `{token}_Forensic_Report_v1.pdf`; the unassigned
  investigator is blocked (API 403/404, direct-URL error page with no
  leaked content, hidden from the list); and the investigator empty state
  is meaningful.

## Automated Testing
No pytest suite is included in this delivery. To add:
```powershell
pip install pytest httpx
# tests/test_api.py — TestClient against FastAPI app
```

## What is NOT tested (by design)
- No synthetic/forged forensic results are ever presented — generated
  reports contain only saved data, and "Not Executed" / "Not Available" /
  "Not Applicable" where data is missing.
- AI summaries are not treated as ground truth (section 12 of a generated
  report labels every AI suggestion as unverified).
