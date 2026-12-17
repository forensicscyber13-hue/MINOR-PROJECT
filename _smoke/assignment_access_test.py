"""Strict admin-controlled case access — 3 accounts, 14 security scenarios.

Model under test
----------------
An Investigator gains access to a case ONLY through an explicit,
Administrator-created assignment record (case, investigator, assigned-by
admin, timestamp, active status, permissions). Submitting a case grants
zero access; revocation blocks every path immediately; ids are never
authorization tokens (IDOR-proof, server-enforced). The assignment
history records every grant/revoke/transfer/modify with admin +
investigator + case ids; only the Administrator can grant, revoke or
transfer; feedback requires an Administrator-released report.

Accounts: admin (seeded) + investigator A (sec_a) + investigator B (sec_b),
both registered by this test. Run against a FRESH local stack only:

    cd backend
    $env:DATABASE_URL="sqlite:///./_boot_test.db"
    python -m uvicorn app.main:app --port 8005

Never runs against the live deployment.
"""
import io
import sys
import time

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


def get(path, hdr, timeout=15):
    return requests.get(BASE + path, headers=hdr, timeout=timeout)


def post(path, hdr, json_body=None, **kw):
    return requests.post(BASE + path, headers=hdr, json=json_body, timeout=15, **kw)


# ---------------------------------------------------------------------------
# Accounts: admin (seeded) + fresh investigators A and B
# ---------------------------------------------------------------------------

admin = login("admin", "Admin@123")
check("admin login", bool(admin))

stamp = str(int(time.time()))[-7:]
for name, email in (("sec_a", f"sec_a_{stamp}@test.local"),
                    ("sec_b", f"sec_b_{stamp}@test.local")):
    r = requests.post(f"{BASE}/auth/register", json={
        "email": email, "username": name, "password": "Test@1234",
        "role": "investigator"}, timeout=15)
    check(f"register {name}", r.status_code in (200, 409), f"{r.status_code} {r.text[:100]}")

invA = login("sec_a", "Test@1234")
invB = login("sec_b", "Test@1234")
check("investigator A login", bool(invA))
check("investigator B login", bool(invB))
if not (admin and invA and invB):
    print("\nFATAL: could not establish the three accounts")
    sys.exit(2)

r = get("/users/", admin)
users = r.json()
id_a = next((u["id"] for u in users if u["username"] == "sec_a"), None)
id_b = next((u["id"] for u in users if u["username"] == "sec_b"), None)
check("account ids resolved", id_a is not None and id_b is not None, (id_a, id_b))


def submit(title, hdr):
    files = [("files", ("note.txt", io.BytesIO(f"evidence for {title}".encode()), "text/plain"))]
    data = {
        "title": title,
        "nature_of_investigation": "Malware Analysis",
        "investigation_request": "Hash and categorise the attached sample",
        "description": "assignment access fixture",
        "case_details": "workstation fixture details",
        "remarks": "assignment access fixture remarks",
    }
    r = requests.post(f"{BASE}/cases/submit", data=data, files=files, headers=hdr, timeout=30)
    return r


def accept(case_id, number):
    r = post(f"/cases/{case_id}/review", admin,
             json_body={"action": "accept", "case_number": number, "note": "ok"})
    return r


def assign(case_id, user_id):
    return post(f"/cases/{case_id}/assign", admin, json_body={"user_id": user_id})


def case_list(hdr):
    r = get("/cases/", hdr)
    return r.json() if r.status_code == 200 else []


# ---------------------------------------------------------------------------
# Scenario 1 — submission grants NO access until the Admin assigns it
# ---------------------------------------------------------------------------

print("\n--- scenario 1: submit -> no access until assigned ---")
TITLE_A = "SECRET-ALPHA-CASE"
r = submit(TITLE_A, invA)
check("A submits a case", r.status_code == 200, f"{r.status_code} {r.text[:150]}")
case_a = r.json().get("case") if r.status_code == 200 else None
cid_a = case_a["id"] if case_a else None
check("A submission recorded", cid_a is not None)

r = accept(cid_a, f"FC-SEC-{stamp}-A")
check("admin accepts A's submission", r.status_code == 200, f"{r.status_code} {r.text[:120]}")

# A (the owner) — zero case access
check("A list hides the unassigned case", not any(c["id"] == cid_a for c in case_list(invA)))
r = get(f"/cases/{cid_a}", invA)
check("A direct case GET denied 403", r.status_code == 403, r.status_code)
check("A 403 detail is generic", "Not authorized" in (r.json().get("detail") or ""),
      r.text[:120])
check("A 403 body leaks no case data", TITLE_A not in r.text and "workstation" not in r.text)
r = get(f"/evidence/{cid_a}", invA)
check("A evidence list denied 403", r.status_code == 403, r.status_code)
r = get(f"/cases/{cid_a}/reports", invA)
check("A case reports denied 403", r.status_code == 403, r.status_code)

# B — cannot even discover it
check("B list hides A's case", not any(c["id"] == cid_a for c in case_list(invB)))
r = get(f"/cases/{cid_a}", invB)
check("B direct case GET denied 403", r.status_code == 403, r.status_code)
r = get(f"/evidence/{cid_a}", invB)
check("B evidence list denied 403", r.status_code == 403, r.status_code)

# Admin sees it (the only party before assignment)
check("admin list shows the submission", any(c["id"] == cid_a for c in case_list(admin)))
r = get(f"/cases/{cid_a}", admin)
check("admin direct case GET allowed", r.status_code == 200, r.status_code)

# Tracking view: own submission, tracking fields only, assigned=False
r = get("/cases/submissions/mine", invA)
row = next((s for s in r.json() if s.get("id") == cid_a), None) if r.status_code == 200 else None
check("A tracks the submission", row is not None, r.status_code)
check("tracking shows not-yet-assigned",
      row is not None and row.get("assigned") is False and row.get("assigned_to_me") is False)
check("tracking carries no case content",
      row is not None and not any(k in row for k in
          ("description", "case_details", "investigation_request", "remarks",
           "owner_username", "assigned_username", "reviewed_by")))
r = get("/cases/submissions/mine", invB)
check("B's tracking view has no A submission",
      r.status_code == 200 and not any(s.get("id") == cid_a for s in r.json()))

# ---------------------------------------------------------------------------
# Scenario 2 — Admin assigns to A -> A accesses
# ---------------------------------------------------------------------------

print("\n--- scenario 2: A assigned -> A accesses ---")
r = assign(cid_a, id_a)
check("admin assigns the case to A", r.status_code == 200 and r.json().get("assigned_to") == id_a,
      f"{r.status_code} {r.text[:120]}")
check("A list now shows the case", any(c["id"] == cid_a for c in case_list(invA)))
r = get(f"/cases/{cid_a}", invA)
check("A direct case GET allowed", r.status_code == 200, r.status_code)
r = get(f"/evidence/{cid_a}", invA)
check("A evidence list allowed", r.status_code == 200 and len(r.json()) >= 1, r.status_code)
r = get("/cases/submissions/mine", invA)
row = next((s for s in r.json() if s.get("id") == cid_a), None) if r.status_code == 200 else None
check("tracking now reports assigned_to_me",
      row is not None and row.get("assigned") is True and row.get("assigned_to_me") is True)

# ---------------------------------------------------------------------------
# Scenario 3 — B cannot access or discover A's assigned case (search/API)
# ---------------------------------------------------------------------------

print("\n--- scenario 3: B cannot reach or discover A's case ---")
b_list = case_list(invB)
check("B list still hides A's case (id)", not any(c["id"] == cid_a for c in b_list))
check("B list hides A's case (number/title/ref)",
      not any(TITLE_A in str(c.get("title", "")) or
              c.get("submission_ref") == case_a.get("submission_ref") for c in b_list))
r = get(f"/cases/{cid_a}", invB)
check("B case GET 403", r.status_code == 403, r.status_code)
r = get(f"/evidence/{cid_a}", invB)
check("B evidence list 403", r.status_code == 403, r.status_code)
r = get(f"/cases/{cid_a}/reports", invB)
check("B case reports 403", r.status_code == 403, r.status_code)
r = get(f"/cases/{cid_a}/feedback", invB)
check("B case feedback 403", r.status_code == 403, r.status_code)
r = post(f"/cases/{cid_a}/feedback", invB,
         json_body={"category": "Other", "description": "x"})
check("B feedback submit 403", r.status_code == 403, r.status_code)
r = requests.post(f"{BASE}/evidence/{cid_a}/upload",
                  files={"file": ("x.txt", io.BytesIO(b"x"), "text/plain")},
                  headers=invB, timeout=15)
check("B evidence upload 403", r.status_code == 403, r.status_code)
r = get("/reports/mine", invB)
check("B my-reports excludes A's case",
      r.status_code == 200 and not any(x.get("case_id") == cid_a for x in r.json()))
r = get("/feedback/mine", invB)
check("B my-feedback excludes A's case",
      r.status_code == 200 and not any(x.get("case_id") == cid_a for x in r.json()))
r = get("/cases/submissions/mine", invB)
check("B submissions-mine excludes A's case",
      r.status_code == 200 and not any(x.get("id") == cid_a for x in r.json()))

# ---------------------------------------------------------------------------
# Scenario 4 — B assigned to B's own case -> B sees B only
# ---------------------------------------------------------------------------

print("\n--- scenario 4: B assigned to B's case -> B sees only B ---")
TITLE_B = "SECRET-BRAVO-CASE"
r = submit(TITLE_B, invB)
check("B submits a case", r.status_code == 200, f"{r.status_code} {r.text[:150]}")
case_b = r.json().get("case") if r.status_code == 200 else None
cid_b = case_b["id"] if case_b else None
r = accept(cid_b, f"FC-SEC-{stamp}-B")
check("admin accepts B's submission", r.status_code == 200, f"{r.status_code} {r.text[:120]}")
r = assign(cid_b, id_b)
check("admin assigns B's case to B", r.status_code == 200 and r.json().get("assigned_to") == id_b,
      f"{r.status_code} {r.text[:120]}")
check("B list shows B's case", any(c["id"] == cid_b for c in case_list(invB)))
check("B list still hides A's case", not any(c["id"] == cid_a for c in case_list(invB)))
r = get(f"/cases/{cid_b}", invB)
check("B can open its own case", r.status_code == 200, r.status_code)

# ---------------------------------------------------------------------------
# Scenario 5 — A cannot access B's case
# ---------------------------------------------------------------------------

print("\n--- scenario 5: A cannot access B's case ---")
check("A list hides B's case", not any(c["id"] == cid_b for c in case_list(invA)))
r = get(f"/cases/{cid_b}", invA)
check("A case GET on B's case 403", r.status_code == 403, r.status_code)
r = get(f"/evidence/{cid_b}", invA)
check("A evidence list on B's case 403", r.status_code == 403, r.status_code)
r = get(f"/cases/{cid_b}/reports", invA)
check("A case reports on B's case 403", r.status_code == 403, r.status_code)
r = post(f"/cases/{cid_b}/feedback", invA,
         json_body={"category": "Other", "description": "x"})
check("A feedback on B's case 403", r.status_code == 403, r.status_code)

# ---------------------------------------------------------------------------
# Scenario 6 — no unassigned report/evidence access (admin release required)
# ---------------------------------------------------------------------------

print("\n--- scenario 6: unassigned report/evidence is unreachable ---")
TITLE_C = "SECRET-CHARLIE-CASE"
r = submit(TITLE_C, invB)  # B submits a third case and is NOT assigned to it
check("B submits case C", r.status_code == 200, f"{r.status_code} {r.text[:150]}")
case_c = r.json().get("case") if r.status_code == 200 else None
cid_c = case_c["id"] if case_c else None
r = accept(cid_c, f"FC-SEC-{stamp}-C")
check("admin accepts case C", r.status_code == 200, f"{r.status_code} {r.text[:120]}")
num_c = f"FC-SEC-{stamp}-C"

# Admin releases a report for the UNASSIGNED case C
r = requests.post(f"{BASE}/cases/{cid_c}/reports",
                  files={"file": ("c-report.pdf", io.BytesIO(b"%PDF-1.4 case c"), "application/pdf")},
                  data={"title": "Case C Report", "notes": "released"}, headers=admin, timeout=30)
check("admin uploads report for unassigned case C", r.status_code == 200,
      f"{r.status_code} {r.text[:150]}")
rid_c = r.json().get("id") if r.status_code == 200 else None

# Owner B (never assigned) and stranger A: zero access
for who, hdr, label in (("owner B", invB, "owner"), ("stranger A", invA, "stranger")):
    r = get(f"/reports/{rid_c}", hdr)
    check(f"{label} report GET on unassigned case 403", r.status_code == 403, r.status_code)
    r = get(f"/reports/{rid_c}/download", hdr)
    check(f"{label} report download on unassigned case 403", r.status_code == 403, r.status_code)
    r = get(f"/evidence/{cid_c}", hdr)
    check(f"{label} evidence list on unassigned case 403", r.status_code == 403, r.status_code)

r = get("/reports/mine", invB)
check("owner my-reports excludes unreleased-to-them report",
      r.status_code == 200 and not any(x.get("id") == rid_c for x in r.json()))
r = get("/reports/mine", invA)
check("stranger my-reports excludes report",
      r.status_code == 200 and not any(x.get("id") == rid_c for x in r.json()))

# Unassigned owner gets no report-ready notification for case C
r = get("/notifications/", invB)
notes = r.json() if r.status_code == 200 else []
check("unassigned owner not notified of case C report",
      not any(num_c in (n.get("message") or "") and "report" in (n.get("message") or "").lower()
              for n in notes),
      [n.get("message") for n in notes][:3])

# Admin can always reach it (full access)
r = get(f"/reports/{rid_c}/download", admin)
check("admin downloads the report", r.status_code == 200, r.status_code)
r = get(f"/evidence/{cid_c}", admin)
check("admin lists case C evidence", r.status_code == 200 and len(r.json()) >= 1, r.status_code)

# Only an Administrator may release (upload) a report
r = requests.post(f"{BASE}/cases/{cid_a}/reports",
                  files={"file": ("fake.pdf", io.BytesIO(b"%PDF-1.4 fake"), "application/pdf")},
                  data={"title": "Not released"}, headers=invA, timeout=30)
check("investigator cannot upload/release a report", r.status_code == 403, r.status_code)

# Admin releases the report for A's assigned case -> A may take it
r = requests.post(f"{BASE}/cases/{cid_a}/reports",
                  files={"file": ("a-report.pdf", io.BytesIO(b"%PDF-1.4 case a"), "application/pdf")},
                  data={"title": "Case A Report", "notes": "released"}, headers=admin, timeout=30)
check("admin uploads report for A's case", r.status_code == 200,
      f"{r.status_code} {r.text[:150]}")
rid_a = r.json().get("id") if r.status_code == 200 else None
r = get(f"/reports/{rid_a}", invA)
check("assigned A can read the released report", r.status_code == 200, r.status_code)
r = get(f"/reports/{rid_a}/download", invA)
check("assigned A can download the released report", r.status_code == 200, r.status_code)
r = get("/reports/mine", invA)
check("A my-reports contains the released report",
      r.status_code == 200 and any(x.get("id") == rid_a for x in r.json()))
r = get(f"/reports/{rid_a}/download", invB)
check("B cannot download A's report", r.status_code == 403, r.status_code)

# ---------------------------------------------------------------------------
# Scenario 7 — revocation blocks immediately, records survive
# ---------------------------------------------------------------------------

print("\n--- scenario 7: revocation blocks immediately ---")
# A files feedback while still assigned (case is report_ready)
r = post(f"/cases/{cid_a}/feedback", invA,
         json_body={"category": "Missing Information", "description": "need logs", "remarks": "high"})
check("assigned A files feedback", r.status_code == 200, f"{r.status_code} {r.text[:150]}")
fid_a = r.json().get("id") if r.status_code == 200 else None

# Admin revokes A's assignment (record kept, never deleted)
r = requests.delete(f"{BASE}/cases/{cid_a}/share/{id_a}", headers=admin, timeout=15)
check("admin revokes A's assignment", r.status_code == 200, f"{r.status_code} {r.text[:120]}")

# Every path closes at once
check("A list loses the case immediately", not any(c["id"] == cid_a for c in case_list(invA)))
r = get(f"/cases/{cid_a}", invA)
check("A case GET 403 right after revocation", r.status_code == 403, r.status_code)
r = get(f"/evidence/{cid_a}", invA)
check("A evidence 403 right after revocation", r.status_code == 403, r.status_code)
r = get(f"/reports/{rid_a}/download", invA)
check("A report download 403 right after revocation", r.status_code == 403, r.status_code)
r = get("/reports/mine", invA)
check("A my-reports loses the report",
      r.status_code == 200 and not any(x.get("id") == rid_a for x in r.json()))
r = get("/feedback/mine", invA)
check("A my-feedback loses the case feedback",
      r.status_code == 200 and not any(x.get("case_id") == cid_a for x in r.json()))

# Audit + records preserved
r = get("/audit/", admin)
audit = r.json() if r.status_code == 200 else []
check("revocation recorded in the audit log",
      any("Revoked access" in (a.get("details") or "") for a in audit),
      [(a.get("action"), a.get("details")) for a in audit[:5]])
r = get("/feedback/", admin)
check("A's feedback preserved after revocation",
      r.status_code == 200 and any(f.get("id") == fid_a for f in r.json()))
r = get("/notifications/", invA)
notes = r.json() if r.status_code == 200 else []
check("A notified of the revocation",
      any("revoked" in (n.get("message") or "").lower() for n in notes),
      [n.get("message") for n in notes][:3])

# ---------------------------------------------------------------------------
# Scenario 8 — modified ids / URLs never bypass the authorization
# ---------------------------------------------------------------------------

print("\n--- scenario 8: tampered ids and URLs do not bypass ---")
r = get(f"/evidence/{cid_a}", admin)
ev_a = r.json()[0]["id"] if r.status_code == 200 and r.json() else None
r = get(f"/evidence/{cid_c}", admin)
ev_c = r.json()[0]["id"] if r.status_code == 200 and r.json() else None
check("evidence ids resolved for tamper tests", ev_a is not None and ev_c is not None)

# A (revoked) and B (never assigned) tamper with A's case resources
for who, hdr, label in (("revoked A", invA, "A"), ("stranger B", invB, "B")):
    r = get(f"/cases/{cid_a}", hdr)
    check(f"{label} tampered case GET still 403", r.status_code == 403, r.status_code)
    r = get(f"/reports/{rid_a}", hdr)
    check(f"{label} tampered report GET still 403", r.status_code == 403, r.status_code)
    r = get(f"/reports/{rid_a}/download", hdr)
    check(f"{label} tampered report download still 403", r.status_code == 403, r.status_code)
    r = get(f"/evidence/{ev_a}/content", hdr)
    check(f"{label} tampered evidence content still 403", r.status_code == 403, r.status_code)

# Cross-case id swaps: A's revoked access must not transfer to case C either
r = get(f"/reports/{rid_c}", invA)
check("A report GET on case C 403", r.status_code == 403, r.status_code)
r = get(f"/evidence/{cid_c}", invA)
check("A evidence list on case C 403", r.status_code == 403, r.status_code)

# Missing / malformed ids: 404 or validation error — never 200, never data
r = get("/cases/999999", invB)
check("missing case id 404", r.status_code == 404, r.status_code)
r = get(f"/cases/{cid_a + 100000}", invB)
check("out-of-range case id 404", r.status_code == 404, r.status_code)
r = get("/reports/999999", invB)
check("missing report id 404", r.status_code == 404, r.status_code)
r = get("/evidence/999999/content", invB)
check("missing evidence id 404", r.status_code == 404, r.status_code)
r = get("/cases/not-a-number", invB)
check("malformed case id rejected (not 200)", r.status_code in (404, 422), r.status_code)
r = get("/cases/-1", invB)
check("negative case id rejected (not 200)", r.status_code in (404, 422), r.status_code)

# Privilege endpoints reject tampering by investigators
r = post(f"/cases/{cid_a}/status", invB, json_body={"status": "closed"})
check("B tampered status set 403", r.status_code == 403, r.status_code)
r = post(f"/cases/{cid_a}/review", invB, json_body={"action": "reject"})
check("B tampered review 403", r.status_code == 403, r.status_code)
r = post(f"/cases/{cid_a}/assign", invB, json_body={"user_id": id_b})
check("B tampered assign 403", r.status_code == 403, r.status_code)
r = post(f"/cases/{cid_a}/share", invB, json_body={"user_id": id_b})
check("B tampered share 403", r.status_code == 403, r.status_code)
r = requests.delete(f"{BASE}/cases/{cid_a}/share/{id_b}", headers=invB, timeout=15)
check("B tampered revoke 403", r.status_code == 403, r.status_code)
r = post(f"/feedback/{fid_a}/respond", invB, json_body={"response": "hijack"})
check("B tampered feedback respond 403", r.status_code == 403, r.status_code)
r = get("/audit/", invB)
check("B cannot read the audit log", r.status_code == 403, r.status_code)
r = requests.patch(f"{BASE}/cases/{cid_a}", headers=invB,
                   json={"title": "hijacked"}, timeout=15)
check("B tampered case PATCH 403", r.status_code == 403, r.status_code)

# A revoked investigator cannot re-grant themselves
r = post(f"/cases/{cid_a}/assign", invA, json_body={"user_id": id_a})
check("revoked A cannot re-assign itself", r.status_code == 403, r.status_code)
r = get(f"/cases/{cid_a}", invA)
check("A still 403 after self-grant attempt", r.status_code == 403, r.status_code)

# ---------------------------------------------------------------------------
# Scenario 9 — Administrator keeps full access
# ---------------------------------------------------------------------------

print("\n--- scenario 9: admin full access ---")
admin_list = case_list(admin)
check("admin lists all three cases",
      all(any(c["id"] == x for c in admin_list) for x in (cid_a, cid_b, cid_c)))
for cid, label in ((cid_a, "A"), (cid_b, "B"), (cid_c, "C")):
    r = get(f"/cases/{cid}", admin)
    check(f"admin reads case {label}", r.status_code == 200, r.status_code)
    r = get(f"/evidence/{cid}", admin)
    check(f"admin lists case {label} evidence", r.status_code == 200 and len(r.json()) >= 1,
          r.status_code)
r = get(f"/reports/{rid_a}/download", admin)
check("admin downloads report A", r.status_code == 200, r.status_code)
r = get("/reports/", admin)
check("admin lists every report",
      r.status_code == 200 and all(any(x.get("id") == i for x in r.json()) for i in (rid_a, rid_c)))
r = get("/feedback/", admin)
check("admin sees all feedback", r.status_code == 200 and len(r.json()) >= 1)
r = get("/audit/", admin)
check("admin reads the audit log", r.status_code == 200 and len(r.json()) >= 1)
r = get("/users/", admin)
check("admin lists users", r.status_code == 200 and len(r.json()) >= 3, r.status_code)
r = get("/cases/submissions/mine", admin)
check("admin tracking view responds (admin has no workflow submissions)",
      r.status_code == 200, r.status_code)

# ---------------------------------------------------------------------------
# Scenario 10 — ONLY an authenticated Admin may create/modify/revoke/approve
# ---------------------------------------------------------------------------

print("\n--- scenario 10: assignment lifecycle is admin-only ---")
r = post(f"/cases/{cid_b}/assign", invA, json_body={"user_id": id_a})
check("A cannot assign cases", r.status_code == 403, r.status_code)
r = post(f"/cases/{cid_b}/assign", invB, json_body={"user_id": id_b})
check("B cannot assign cases", r.status_code == 403, r.status_code)
r = post(f"/cases/{cid_b}/share", invA, json_body={"user_id": id_a})
check("A cannot share cases", r.status_code == 403, r.status_code)
r = requests.delete(f"{BASE}/cases/{cid_b}/share/{id_b}", headers=invB, timeout=15)
check("B cannot revoke assignments", r.status_code == 403, r.status_code)
r = post(f"/cases/{cid_c}/review", invA, json_body={"action": "accept", "case_number": "FC-EVIL-1"})
check("A cannot approve its own submission", r.status_code == 403, r.status_code)
r = post(f"/cases/{cid_c}/status", invA, json_body={"status": "closed"})
check("A cannot set case status", r.status_code == 403, r.status_code)

# Unauthenticated requests are rejected outright
r = requests.get(f"{BASE}/cases/", timeout=15)
check("anonymous case list rejected", r.status_code in (401, 403), r.status_code)
r = requests.post(f"{BASE}/cases/{cid_a}/assign", json={"user_id": id_a}, timeout=15)
check("anonymous assignment rejected", r.status_code in (401, 403), r.status_code)

# Admin re-approves A -> the record is renewed and access returns
r = assign(cid_a, id_a)
check("admin re-assigns A (renewal)", r.status_code == 200 and r.json().get("assigned_to") == id_a,
      f"{r.status_code} {r.text[:120]}")
r = get(f"/cases/{cid_a}", invA)
check("A access restored after re-assignment", r.status_code == 200, r.status_code)
r = get("/audit/", admin)
audit = r.json() if r.status_code == 200 else []
actions = [a.get("action") for a in audit]
check("audit trail holds assign + revoke records",
      "assign_case" in actions and "unshare_case" in actions,
      sorted(set(actions)))

# ---------------------------------------------------------------------------
# Scenario 11 — complete assignment history (Admin-only, structured)
# ---------------------------------------------------------------------------

print("\n--- scenario 11: complete assignment history ---")
r = get("/auth/me", admin)
admin_id = r.json().get("id") if r.status_code == 200 else None
check("admin id resolved", admin_id is not None)

r = get("/assignments/history", admin)
check("admin reads the assignment history", r.status_code == 200 and isinstance(r.json(), list),
      r.status_code)
hist = r.json() if r.status_code == 200 else []
check("history rows carry case/investigator/admin ids + timestamp",
      all(all(k in e for k in ("case_id", "investigator_id", "admin_id", "action", "created_at"))
          for e in hist) and len(hist) >= 3, len(hist))
ev = [e for e in hist if e["case_id"] == cid_a]
check("history records the original grant (assigned)",
      any(e["action"] == "assigned" and e["investigator_id"] == id_a and e["admin_id"] == admin_id
          for e in ev))
check("history records the revocation (revoked)",
      any(e["action"] == "revoked" and e["investigator_id"] == id_a for e in ev))
# Re-running the assignment while A is still primary = a modification
r = assign(cid_a, id_a)
check("re-assign of the current primary succeeds", r.status_code == 200, r.status_code)
hist = get("/assignments/history", admin).json()
check("history records the renewal (modified)",
      any(e["case_id"] == cid_a and e["action"] == "modified" and e["investigator_id"] == id_a
          for e in hist))

r = get(f"/assignments/history?case_id={cid_a}", admin)
check("history filters by case", r.status_code == 200 and len(r.json()) > 0
      and all(e["case_id"] == cid_a for e in r.json()), r.status_code)
r = get(f"/assignments/history?investigator_id={id_b}", admin)
check("history filters by investigator", r.status_code == 200
      and all(e["investigator_id"] == id_b for e in r.json()), r.status_code)
r = get("/assignments/history", invA)
check("investigator A cannot read the history", r.status_code == 403, r.status_code)
r = get("/assignments/history", invB)
check("investigator B cannot read the history", r.status_code == 403, r.status_code)
r = requests.get(f"{BASE}/assignments/history", timeout=15)
check("anonymous history request rejected", r.status_code in (401, 403), r.status_code)

# ---------------------------------------------------------------------------
# Scenario 12 — transfer case access between investigators (atomic)
# ---------------------------------------------------------------------------

print("\n--- scenario 12: transfer access between investigators ---")
r = post("/assignments/transfer", admin,
         json_body={"case_id": cid_b, "from_user_id": id_b, "to_user_id": id_a})
check("admin transfers cid_b from B to A",
      r.status_code == 200 and r.json().get("assigned_to") == id_a,
      f"{r.status_code} {r.text[:150]}")
check("B loses the case immediately", not any(c["id"] == cid_b for c in case_list(invB)))
r = get(f"/cases/{cid_b}", invB)
check("B case GET 403 right after transfer", r.status_code == 403, r.status_code)
r = get(f"/evidence/{cid_b}", invB)
check("B evidence 403 right after transfer", r.status_code == 403, r.status_code)
check("A gains the case", any(c["id"] == cid_b for c in case_list(invA)))
r = get(f"/cases/{cid_b}", invA)
check("A case GET 200 after transfer", r.status_code == 200, r.status_code)

hist = get("/assignments/history", admin).json()
check("history records 'transferred' for the gaining investigator",
      any(e["action"] == "transferred" and e["case_id"] == cid_b
          and e["investigator_id"] == id_a and e["admin_id"] == admin_id for e in hist))
check("history records 'revoked' for the losing investigator",
      any(e["action"] == "revoked" and e["case_id"] == cid_b
          and e["investigator_id"] == id_b and "transferred" in (e.get("note") or "")
          for e in hist))
r = get("/audit/", admin)
check("audit log records transfer_case",
      r.status_code == 200 and any(a.get("action") == "transfer_case" for a in r.json()))
r = get("/notifications/", invB)
notes = r.json() if r.status_code == 200 else []
check("losing investigator notified (revocation kind)",
      any(n.get("case_id") == cid_b and n.get("kind") == "revocation" for n in notes),
      [n.get("message") for n in notes][:3])
r = get("/notifications/", invA)
notes = r.json() if r.status_code == 200 else []
check("gaining investigator notified of access",
      any(n.get("case_id") == cid_b and "granted" in (n.get("message") or "").lower()
          for n in notes),
      [n.get("message") for n in notes][:3])

# Transfer validations
r = post("/assignments/transfer", admin,
         json_body={"case_id": cid_b, "from_user_id": id_a, "to_user_id": id_a})
check("transfer to the same investigator rejected 400", r.status_code == 400, r.status_code)
r = post("/assignments/transfer", admin,
         json_body={"case_id": cid_b, "from_user_id": id_b, "to_user_id": id_a})
check("transfer from a non-holder rejected 404", r.status_code == 404, r.status_code)
r = post("/assignments/transfer", admin,
         json_body={"case_id": cid_c, "from_user_id": id_a, "to_user_id": id_b})
check("transfer on an unassigned case rejected 404", r.status_code == 404, r.status_code)
# 409: B holds a share of cid_a, A is already the primary there
r = post(f"/cases/{cid_a}/share", admin, json_body={"user_id": id_b})
check("admin shares cid_a with B (granted event)", r.status_code == 200, r.status_code)
r = post("/assignments/transfer", admin,
         json_body={"case_id": cid_a, "from_user_id": id_b, "to_user_id": id_a})
check("transfer to an investigator who already has access rejected 409",
      r.status_code == 409, r.status_code)
# ONLY the Administrator can transfer
r = post("/assignments/transfer", invA,
         json_body={"case_id": cid_a, "from_user_id": id_a, "to_user_id": id_b})
check("investigator A cannot transfer", r.status_code == 403, r.status_code)
r = post("/assignments/transfer", invB,
         json_body={"case_id": cid_b, "from_user_id": id_a, "to_user_id": id_b})
check("investigator B cannot transfer", r.status_code == 403, r.status_code)
r = requests.post(f"{BASE}/assignments/transfer",
                  json={"case_id": cid_a, "from_user_id": id_a, "to_user_id": id_b}, timeout=15)
check("anonymous transfer rejected", r.status_code in (401, 403), r.status_code)
# cleanup: B must not keep the cid_a share from the 409 test
r = requests.delete(f"{BASE}/cases/{cid_a}/share/{id_b}", headers=admin, timeout=15)
check("cleanup: B's cid_a share revoked", r.status_code == 200, r.status_code)
r = get(f"/cases/{cid_a}", invB)
check("B denied cid_a after cleanup", r.status_code == 403, r.status_code)

# ---------------------------------------------------------------------------
# Scenario 13 — no hardcoded assignments; notifications + search stay scoped
# ---------------------------------------------------------------------------

print("\n--- scenario 13: default-deny seeding, notification and search isolation ---")
inv_seed = login("investigator", "Investigator@123")
check("seeded investigator login", bool(inv_seed))
if inv_seed:
    r = get("/cases/", inv_seed)
    seed_list = r.json() if r.status_code == 200 else []
    check("seeded demo case starts RESTRICTED (never auto-assigned)",
          not any((c.get("case_number") or "") == "FC-LIVE-20261208" for c in seed_list),
          len(seed_list))
r = get("/cases/", admin)
demo = next((c for c in r.json() if c.get("case_number") == "FC-LIVE-20261208"), None)
check("admin sees the demo case with zero access holders",
      demo is not None and not demo.get("assigned_to") and not demo.get("shared_with_ids"),
      demo and (demo.get("assigned_to"), demo.get("shared_with_ids")))

# Notification re-filtering: a non-owner's grant notice must vanish on revocation
r = post(f"/cases/{cid_c}/share", admin, json_body={"user_id": id_a})
check("admin shares cid_c with A", r.status_code == 200, r.status_code)
r = get("/notifications/", invA)
notes = r.json() if r.status_code == 200 else []
check("A sees the grant notice while assigned",
      any(n.get("case_id") == cid_c and n.get("kind") == "share" for n in notes))
r = requests.delete(f"{BASE}/cases/{cid_c}/share/{id_a}", headers=admin, timeout=15)
check("admin revokes A's share on cid_c", r.status_code == 200, r.status_code)
r = get("/notifications/", invA)
notes = r.json() if r.status_code == 200 else []
check("grant notice disappears after revocation",
      not any(n.get("case_id") == cid_c and n.get("kind") == "share" for n in notes),
      [n.get("message") for n in notes][:3])
check("revocation notice survives for A",
      any(n.get("case_id") == cid_c and n.get("kind") == "revocation" for n in notes))

# Search parameters never widen access — results stay server-authorized only
r = get(f"/cases/?q={TITLE_A}", invB)
check("B search param returns zero foreign cases",
      r.status_code == 200 and r.json() == [], f"{r.status_code} {r.text[:120]}")
r = get(f"/cases/?q=SECRET&search=FC-SEC&title={TITLE_A}", invA)
a_ids = [c["id"] for c in r.json()] if r.status_code == 200 else None
check("A search param returns only A's authorized cases",
      a_ids is not None and set(a_ids).issubset({cid_a, cid_b}) and cid_c not in a_ids,
      a_ids)

# ---------------------------------------------------------------------------
# Scenario 14 — feedback requires an Administrator-released report
# ---------------------------------------------------------------------------

print("\n--- scenario 14: feedback gated on an admin-released report ---")
r = post(f"/cases/{cid_b}/status", admin, json_body={"status": "report_ready"})
check("admin forces report_ready on a reportless case", r.status_code == 200, r.status_code)
r = post(f"/cases/{cid_b}/feedback", invA,
         json_body={"category": "Other", "description": "x"})
check("feedback with no released report rejected 409", r.status_code == 409, r.status_code)
r = post(f"/cases/{cid_b}/feedback", invA,
         json_body={"category": "Other", "description": "x", "report_id": rid_c})
check("feedback pointing at another case's report rejected 404", r.status_code == 404,
      r.status_code)
r = requests.post(f"{BASE}/cases/{cid_b}/reports",
                  files={"file": ("b-report.pdf", io.BytesIO(b"%PDF-1.4 case b"), "application/pdf")},
                  data={"title": "Case B Report", "notes": "released"}, headers=admin, timeout=30)
check("admin releases the report for cid_b", r.status_code == 200,
      f"{r.status_code} {r.text[:120]}")
r = post(f"/cases/{cid_b}/feedback", invA,
         json_body={"category": "Missing Information", "description": "need logs"})
check("feedback accepted once the report is released", r.status_code == 200,
      f"{r.status_code} {r.text[:150]}")

# ---------------------------------------------------------------------------

print()
print("FAILURES:", len(fails))
for f in fails:
    print("  -", f)
print(f"\n{14} scenarios executed; {'ALL CHECKS PASSED' if not fails else 'SECURITY TEST FAILED'}")
sys.exit(1 if fails else 0)
