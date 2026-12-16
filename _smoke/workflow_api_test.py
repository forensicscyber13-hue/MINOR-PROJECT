"""Quick workflow smoke test against a local uvicorn (fresh DB)."""
import requests

BASE = "http://127.0.0.1:8005"
fails = []


def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + (" | " + str(extra) if extra else ""))
    if not cond:
        fails.append(name)


def login(u, p):
    r = requests.post(f"{BASE}/auth/login", json={"username": u, "password": p}, timeout=15)
    if r.status_code != 200:
        return None
    tok = r.json().get("access_token")
    return {"Authorization": f"Bearer {tok}"} if tok else None


admin = login("admin", "Admin@123")
inv = login("investigator", "Investigator@123")
check("admin login", bool(admin))
check("investigator login", bool(inv))

# Unknown credentials must be rejected (bad login -> 400 from this API)
r = requests.post(f"{BASE}/auth/login", json={"username": "ghost", "password": "Ghost@1234"}, timeout=15)
check("unknown account login rejected", r.status_code in (400, 401), r.status_code)

# Registration never honours a client-supplied role: only investigator exists
r = requests.post(f"{BASE}/auth/register", json={
    "email": "x1@test.local", "username": "xxx1", "password": "Test@1234",
    "role": "superuser"}, timeout=15)
check("register: client-supplied role forced to investigator",
      r.status_code == 200 and r.json().get("role") == "investigator",
      f"{r.status_code} {r.text[:120]}")
r = requests.post(f"{BASE}/auth/register", json={
    "email": "x2@test.local", "username": "xxx2", "password": "Test@1234",
    "role": "admin"}, timeout=15)
check("register: admin role forced to investigator",
      r.status_code == 200 and r.json().get("role") == "investigator",
      f"{r.status_code} {r.text[:120]}")

# Second investigator for cross-access tests
r = requests.post(f"{BASE}/auth/register", json={
    "email": "inv2@test.local", "username": "inv2", "password": "Investigator@123",
    "role": "investigator"}, timeout=15)
check("register inv2", r.status_code in (200, 409), f"{r.status_code} {r.text[:120]}")
inv2 = login("inv2", "Investigator@123")
check("inv2 login", bool(inv2))

# Admin-only: users list
r = requests.get(f"{BASE}/users/", headers=inv, timeout=15)
check("investigator cannot list users", r.status_code == 403, r.status_code)
r = requests.get(f"{BASE}/users/", headers=admin, timeout=15)
check("admin lists users", r.status_code == 200 and len(r.json()) >= 2, r.status_code)

# Admin-only: audit
r = requests.get(f"{BASE}/audit/", headers=inv, timeout=15)
check("investigator cannot read audit", r.status_code == 403, r.status_code)
r = requests.get(f"{BASE}/audit/", headers=admin, timeout=15)
check("admin reads audit", r.status_code == 200, r.status_code)

# Investigator submits a case
import io
files = [("files", ("note.txt", io.BytesIO(b"evidence bytes"), "text/plain"))]
data = {
    "title": "Suspicious file activity",
    "nature_of_investigation": "Malware analysis",
    "investigation_request": "Check hashes of attached sample",
    "description": "desc",
    "case_details": "details",
    "remarks": "remarks",
}
r = requests.post(f"{BASE}/cases/submit", data=data, files=files, headers=inv, timeout=30)
check("submit case", r.status_code == 200, f"{r.status_code} {r.text[:200]}")
case = r.json().get("case") if r.status_code == 200 else None
cid = case["id"] if case else None
check("submission ref present", bool(case and case.get("submission_ref")), case and case.get("submission_ref"))
check("status pending_review", bool(case and case["status"] == "pending_review"), case and case["status"])

# Admin sees it in queue
r = requests.get(f"{BASE}/cases/", headers=admin, timeout=15)
check("admin sees submission", any(c["id"] == cid for c in r.json()))

# inv2 must NOT see it
r = requests.get(f"{BASE}/cases/", headers=inv2, timeout=15)
check("inv2 does not see others case", not any(c["id"] == cid for c in r.json()))
r = requests.get(f"{BASE}/cases/{cid}", headers=inv2, timeout=15)
check("inv2 direct GET denied 403", r.status_code == 403, r.status_code)
r = requests.get(f"{BASE}/evidence/{cid}", headers=inv2, timeout=15)
check("inv2 evidence list denied 403", r.status_code == 403, r.status_code)

# Admin review: request info
r = requests.post(f"{BASE}/cases/{cid}/review", json={"action": "request_info", "note": "Need sample source"}, headers=admin, timeout=15)
check("admin request_info", r.status_code == 200 and r.json()["status"] == "additional_info_required", f"{r.status_code}")
# Investigator responds
r = requests.post(f"{BASE}/cases/{cid}/respond", json={"response_note": "Sample from workstation WS-12"}, headers=inv, timeout=15)
check("investigator respond", r.status_code == 200 and r.json()["status"] == "pending_review", r.status_code)

# Submission tracking view: own submissions only, tracking fields only —
# never case content, evidence or who is involved.
r = requests.get(f"{BASE}/cases/submissions/mine", headers=inv, timeout=15)
mine = r.json() if r.status_code == 200 else []
row = next((s for s in mine if s.get("id") == cid), None)
check("owner tracks own submission", r.status_code == 200 and row is not None, r.status_code)
check("tracking view carries no case content",
      row is not None and not any(k in row for k in
          ("description", "case_details", "investigation_request",
           "owner_username", "assigned_username", "reviewed_by")),
      sorted(row.keys()) if row else None)
r = requests.get(f"{BASE}/cases/submissions/mine", headers=inv2, timeout=15)
check("others submissions not listed",
      r.status_code == 200 and not any(s.get("id") == cid for s in r.json()),
      r.status_code)
# Accept with unique case number
r = requests.post(f"{BASE}/cases/{cid}/review", json={"action": "accept", "case_number": "FC-2026-TEST-001", "note": "ok"}, headers=admin, timeout=15)
check("admin accept + case number", r.status_code == 200 and r.json()["case_number"] == "FC-2026-TEST-001", f"{r.status_code} {r.text[:150]}")
# Duplicate case number rejected
r = requests.post(f"{BASE}/cases/{cid}/review", json={"action": "accept", "case_number": "FC-2026-TEST-001"}, headers=admin, timeout=15)
check("duplicate case number blocked", r.status_code in (400, 409), r.status_code)

# Engines admin-only
r = requests.get(f"{BASE}/anti-trace/case/{cid}/verify-all", headers=inv, timeout=15)
check("anti-trace admin-only", r.status_code == 403, r.status_code)
r = requests.get(f"{BASE}/anti-trace/case/{cid}/verify-all", headers=admin, timeout=15)
check("anti-trace admin runs", r.status_code == 200, r.status_code)
r = requests.get(f"{BASE}/threat-replay/case/{cid}/timeline", headers=inv, timeout=15)
check("threat-replay admin-only", r.status_code == 403, r.status_code)
r = requests.get(f"{BASE}/threat-replay/case/{cid}/timeline", headers=admin, timeout=15)
check("threat-replay admin runs", r.status_code == 200, r.status_code)
r = requests.post(f"{BASE}/evidence/{cid}/correlate", headers=inv, timeout=15)
check("fusion correlate admin-only", r.status_code == 403, r.status_code)
r = requests.post(f"{BASE}/evidence/{cid}/correlate", headers=admin, timeout=15)
check("fusion correlate admin runs", r.status_code == 200, r.status_code)
r = requests.get(f"{BASE}/investigation/case/{cid}/summary", headers=inv, timeout=60)
check("investigation AI admin-only", r.status_code == 403, r.status_code)

# Status transition
r = requests.post(f"{BASE}/cases/{cid}/status", json={"status": "under_examination"}, headers=admin, timeout=15)
check("admin status set", r.status_code == 200 and r.json()["status"] == "under_examination", r.status_code)
r = requests.post(f"{BASE}/cases/{cid}/status", json={"status": "closed"}, headers=inv, timeout=15)
check("investigator cannot set status", r.status_code == 403, r.status_code)
r = requests.post(f"{BASE}/cases/{cid}/status", json={"status": "bogus"}, headers=admin, timeout=15)
check("invalid status rejected", r.status_code == 400, r.status_code)

# Assignment + sharing
r = requests.get(f"{BASE}/users/", headers=admin, timeout=15)
users = r.json()
inv2_id = next((u["id"] for u in users if u["username"] == "inv2"), None)
r = requests.post(f"{BASE}/cases/{cid}/assign", json={"user_id": inv2_id}, headers=admin, timeout=15)
check("admin assigns inv2", r.status_code == 200 and r.json()["assigned_to"] == inv2_id, r.status_code)
r = requests.get(f"{BASE}/cases/{cid}", headers=inv2, timeout=15)
check("inv2 now sees assigned case", r.status_code == 200, r.status_code)
r = requests.get(f"{BASE}/cases/{cid}/evidence", headers=inv2, timeout=15)
# evidence router path is /evidence/{case_id}
r = requests.get(f"{BASE}/evidence/{cid}", headers=inv2, timeout=15)
check("inv2 sees evidence when assigned", r.status_code == 200, r.status_code)
# The submitting investigator (owner) was NOT assigned — no case access.
r = requests.get(f"{BASE}/cases/{cid}", headers=inv, timeout=15)
check("unassigned owner case GET denied 403", r.status_code == 403, r.status_code)

# Report upload (admin) -> download (inv2) -> denied for stranger
r = requests.post(f"{BASE}/cases/{cid}/reports",
                  files={"file": ("report.pdf", io.BytesIO(b"%PDF-1.4 test"), "application/pdf")},
                  data={"title": "Final Report", "notes": "v1"}, headers=admin, timeout=30)
check("admin uploads report", r.status_code == 200, f"{r.status_code} {r.text[:200]}")
rid = r.json().get("id") if r.status_code == 200 else None
r = requests.get(f"{BASE}/reports/{rid}/download", headers=inv2, timeout=15)
check("inv2 downloads assigned report", r.status_code == 200, r.status_code)
r = requests.get(f"{BASE}/reports/{rid}/download", headers=inv, timeout=15)
check("unassigned owner report download denied 403", r.status_code == 403, r.status_code)

# inv3 stranger denied
inv3 = None
r = requests.post(f"{BASE}/auth/register", json={"email": "inv3@test.local", "username": "inv3",
                  "password": "Investigator@123", "role": "investigator"}, timeout=15)
inv3 = login("inv3", "Investigator@123")
if inv3:
    r = requests.get(f"{BASE}/reports/{rid}/download", headers=inv3, timeout=15)
    check("stranger report download 403", r.status_code == 403, r.status_code)
    r = requests.get(f"{BASE}/cases/{cid}/reports", headers=inv3, timeout=15)
    check("stranger case reports 403", r.status_code == 403, r.status_code)

# Feedback — assignment-only: the unassigned owner is denied, the assigned
# investigator files it (case is at report_ready after the upload above)
r = requests.post(f"{BASE}/cases/{cid}/feedback",
                  json={"category": "Missing Information", "description": "Need network logs", "remarks": "urgent"},
                  headers=inv, timeout=15)
check("unassigned owner feedback denied 403", r.status_code == 403, r.status_code)
r = requests.post(f"{BASE}/cases/{cid}/feedback",
                  json={"category": "Missing Information", "description": "Need network logs", "remarks": "urgent"},
                  headers=inv2, timeout=15)
check("assigned investigator submits feedback", r.status_code == 200, f"{r.status_code} {r.text[:200]}")
fid = r.json().get("id") if r.status_code == 200 else None
r = requests.post(f"{BASE}/cases/{cid}/feedback",
                  json={"category": "Other", "description": "x"}, headers=admin, timeout=15)
check("admin cannot file feedback", r.status_code == 400, r.status_code)
if inv3:
    r = requests.post(f"{BASE}/cases/{cid}/feedback",
                      json={"category": "Other", "description": "x"}, headers=inv3, timeout=15)
    check("stranger feedback 403", r.status_code == 403, r.status_code)
r = requests.post(f"{BASE}/feedback/{fid}/respond", json={"response": "Logs attached in v2"}, headers=admin, timeout=15)
check("admin responds feedback", r.status_code == 200 and r.json()["response"], r.status_code)

# Notifications
r = requests.get(f"{BASE}/notifications/", headers=inv, timeout=15)
notes = r.json()
check("investigator has notifications", len(notes) > 0, len(notes))
r = requests.get(f"{BASE}/notifications/", headers=inv2, timeout=15)
check("inv2 has assignment notification", any("assigned" in n["message"].lower() for n in r.json()),
      [n["message"] for n in r.json()][:3])

# Disallowed file upload type (evidence store is forensic: .exe/.bin are
# legitimate evidence, but script/page types are not on the allow-list).
# Access is checked first: the unassigned owner cannot upload at all.
r = requests.post(f"{BASE}/evidence/{cid}/upload",
                  files={"file": ("note2.txt", io.BytesIO(b"ok"), "text/plain")},
                  headers=inv, timeout=15)
check("unassigned owner upload denied 403", r.status_code == 403, r.status_code)
r = requests.post(f"{BASE}/evidence/{cid}/upload",
                  files={"file": ("page.html", io.BytesIO(b"<html>"), "text/html")},
                  headers=inv2, timeout=15)
check("html upload rejected", r.status_code == 400, r.status_code)
r = requests.post(f"{BASE}/evidence/{cid}/upload",
                  files={"file": ("note2.txt", io.BytesIO(b"ok"), "text/plain")},
                  headers=inv2, timeout=15)
check("allowed txt upload accepted", r.status_code == 200, r.status_code)

# File size limit (set small via header? just trust config) - skip

# Review queue statuses guard: reviewing a closed case
r = requests.post(f"{BASE}/cases/{cid}/review", json={"action": "reject"}, headers=admin, timeout=15)
check("cannot review non-queue case", r.status_code == 409, r.status_code)

print()
print("FAILURES:", len(fails))
for f in fails:
    print("  -", f)
