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
- Roles: `admin` (all cases, engines, audit log, user management), `investigator` (own / assigned / shared cases only). The former `viewer` role has been removed; startup migration re-homes any surviving viewer rows as `investigator`.
- Route-level guards via `require_role([...])` / `require_admin`; per-case authorization via `ensure_case_access()` (owner, assigned or explicitly shared — never trust a case id from the client).

## Secrets Management
- `SECRET_KEY`, `GEMINI_API_KEY`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` are backend-only, loaded from `.env`.
- `.env` is gitignored and must never be committed.
- The frontend never receives API keys; all AI calls go through the backend `/investigation` endpoint.

## CORS
Configured to allow the local dev frontend; tighten `allow_origins` to your production domain before deployment.

## Limitations / Disclaimer
This platform is an academic final-year project. It demonstrates forensic workflow concepts and is not a certified forensic toolchain. AI-generated content must be independently verified by a qualified investigator before any evidentiary use.
