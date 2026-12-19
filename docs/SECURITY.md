# Security — EvidenceFusion AI

## Forensic Guarantees
1. **Original evidence is never modified.** Uploads are copied into private working-copy storage; all hashing and analysis run on the copy.
2. **Chain of custody.** Every action (case create, upload, verify, event add, summary) is written to an immutable `audit_logs` table with user ID, timestamp, action, resource type/ID, and details.
3. **Private storage.** Evidence is stored outside the public web root (dev: `storage/evidence/`; prod: private Cloudflare R2 bucket).
4. **No binary execution.** Metadata extraction reads filesystem stats only; uploaded executables/scripts are never executed.
5. **File validation.** Uploads are checked against an allowed-extension list before ingest.
6. **AI separated from verified findings.** Google Gemini summaries are labeled `ai_generated` and are investigative aids only — never admissible as verified forensic evidence. Verified findings (hashes, integrity, timeline) come from the local engines. Generated reports carry the same rule: section 12 (AI Investigation Summary) explicitly labels its text as unverified, and AI generation has a hard timeout that degrades to "Not Available" rather than blocking or fabricating content.

## Authentication & RBAC
- Stateless JWT (HS256) with configurable expiry.
- Passwords hashed with bcrypt.
- Roles: `admin` (all cases, engines, audit log, user management) and `investigator` — exactly two. The startup migration normalizes any other role value to `investigator`.
- Route-level guards via `require_role([...])` / `require_admin`.

## Case Access Control (assignment-only, IDOR-proof)
- An investigator can reach a case **only through an explicit,
  Administrator-created `CaseAssignment` record** (case ID, investigator
  user ID, assigned-by admin user ID, assignment timestamp, `status`
  `active`/`revoked`, `permissions`). Submitting a case grants **zero**
  access: it is visible to admins only until the admin accepts and assigns
  it to a chosen investigator.
- **No hardcoded or predefined assignments exist anywhere.** The seed
  creates accounts and demo cases **without** assigning any of them —
  every grant is made dynamically from the dashboard, and a fresh
  deployment starts with every case restricted to the Administrator alone.
- `ensure_case_access()` / `can_access_case()` (in `deps.py`) re-check
  authentication → role → active assignment for **that exact user and
  case** on every case, evidence, report, feedback, notification, download
  and search endpoint — enforcement is server-side only; the frontend
  never decides visibility.
- **IDOR-proof:** tampered ids, modified URLs, cross-case id swaps and
  self-grant attempts all fail; missing resources → `404`, forbidden →
  `403` with a generic detail that discloses no case content, evidence,
  storage paths, internal notes or whether another investigator's case
  exists.
- **Revocation is immediate:** revoking flips the assignment row to
  `revoked` (rows are never deleted), closing list/detail/evidence/
  report/feedback access at once while audit logs and feedback are
  preserved; the revocation itself is written to the audit trail and
  notified to the investigator. The investigator's notification list is
  **re-filtered by current access**: case notifications for a revoked
  case disappear immediately (only the revocation notice itself, and
  updates on their own submissions, survive).
- Report visibility additionally requires **admin release**: a report is
  only served to an investigator holding an active assignment **and** with
  `status == "released"` — drafts, pending-approval and approved-but-
  unreleased generated reports are Administrator-only, and uploaded files
  are released on upload. Investigators can never generate, upload,
  approve or release a report (every workflow endpoint is
  `require_admin`; `403` otherwise), downloads re-check the same rule
  server-side, and feedback is only accepted against an
  Administrator-released report.
- **Report content integrity:** generated reports are built only from
  saved rows (evidence hashes, persisted module runs, audit/assignment
  records) — never invented; the rendered PDF's sha256/sha512 are stored
  on the report row, every transition is audit-logged, and released
  versions are immutable (regeneration only refreshes an unreleased
  draft; after release a regeneration creates the next version while the
  old one stays retrievable).
- Only an authenticated admin may create, modify, revoke, **transfer** or
  approve assignments (`/assign`, `/share`, `DELETE /share/{id}`,
  `/assignments/transfer`, `/review`, `/status`, `PATCH /cases/{id}`,
  `/assignments/history`) — investigators and anonymous callers get
  `403`/`401`.
- **Complete assignment history:** every permission action (assigned,
  granted, revoked, transferred, modified) is appended to the
  `assignment_events` table with the Administrator ID, investigator ID,
  case ID, action and timestamp (plus matching `audit_logs` rows), and
  surfaced to the admin at `/access-management`.
- Proven by `_smoke/assignment_access_test.py`: 3 accounts (admin,
  investigator A, investigator B) × 14 required scenarios, all passing.

## Secrets Management
- `SECRET_KEY`, `GEMINI_API_KEY`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` are backend-only, loaded from `.env`.
- `.env` is gitignored and must never be committed.
- The frontend never receives API keys; all AI calls go through the backend `/investigation` endpoint.

## CORS
Configured to allow the local dev frontend; tighten `allow_origins` to your production domain before deployment.

## Limitations / Disclaimer
This platform is an academic final-year project. It demonstrates forensic workflow concepts and is not a certified forensic toolchain. AI-generated content must be independently verified by a qualified investigator before any evidentiary use.
