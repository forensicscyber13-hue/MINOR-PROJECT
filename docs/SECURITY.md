# Security — EvidenceFusion AI

## Forensic Guarantees
1. **Original evidence is never modified.** Uploads are copied into private working-copy storage; all hashing and analysis run on the copy.
2. **Chain of custody.** Every action (case create, upload, verify, event add, summary) is written to an immutable `audit_logs` table with user ID, timestamp, action, resource type/ID, and details.
3. **Private storage.** Evidence is stored outside the public web root (dev: `storage/evidence/`; prod: private Cloudflare R2 bucket).
4. **No binary execution.** Metadata extraction reads filesystem stats only; uploaded executables/scripts are never executed.
5. **File validation.** Uploads are checked against an allowed-extension list before ingest.
6. **AI separated from verified findings.** Google Gemini summaries are labeled `ai_generated` and are investigative aids only — never admissible as verified forensic evidence. Verified findings (hashes, integrity, timeline) come from the local engines.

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
  report/feedback access at once while audit logs, feedback and past
  notifications are preserved; the revocation itself is written to the
  audit trail and notified to the investigator.
- Report visibility additionally requires **admin release**: reports are
  only served to assigned investigators when uploaded by an admin;
  investigators can never upload/release a report.
- Only an authenticated admin may create, modify, revoke or approve
  assignments (`/assign`, `/share`, `DELETE /share/{id}`, `/review`,
  `/status`, `PATCH /cases/{id}`) — investigators and anonymous callers
  get `403`/`401`.
- Proven by `_smoke/assignment_access_test.py`: 3 accounts (admin,
  investigator A, investigator B) × 10 required scenarios, all passing.

## Secrets Management
- `SECRET_KEY`, `GEMINI_API_KEY`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` are backend-only, loaded from `.env`.
- `.env` is gitignored and must never be committed.
- The frontend never receives API keys; all AI calls go through the backend `/investigation` endpoint.

## CORS
Configured to allow the local dev frontend; tighten `allow_origins` to your production domain before deployment.

## Limitations / Disclaimer
This platform is an academic final-year project. It demonstrates forensic workflow concepts and is not a certified forensic toolchain. AI-generated content must be independently verified by a qualified investigator before any evidentiary use.
