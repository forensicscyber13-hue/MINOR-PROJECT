# Testing — EvidenceFusion AI

## Manual Test Procedure

### 1. Start the services
- Backend: `uvicorn app.main:app --host 127.0.0.1 --port 8000`
- Frontend: `npm run dev` (or single-origin via backend :8000)

### 2. Authentication
- [ ] Login with a locally seeded account (see `backend/app/main.py` → `seed_default_users`) → receives JWT
- [ ] Login with a viewer-role account → receives JWT but cannot access `/audit/` (403)
- [ ] Invalid credentials → 400
- [ ] Expired/missing token on protected route → 401

### 3. Cases
- [ ] Create a case → appears in case list
- [ ] Viewer cannot create/edit cases (RBAC enforced on router if applied)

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
- [ ] Admin/investigator can view; viewer access restricted

## Automated Testing
No pytest suite is included in this delivery. To add:
```powershell
pip install pytest httpx
# tests/test_api.py — TestClient against FastAPI app
```

## What is NOT tested (by design)
- No synthetic/forged forensic results are ever presented.
- AI summaries are not treated as ground truth.
