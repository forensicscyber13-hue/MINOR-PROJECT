"""Live read-only verification of the Access Management endpoints.

Rejects-only POSTs (400/403/401) so nothing on the live DB is mutated.
"""
import requests

BASE = "https://evidencefusion-api-6ggi.onrender.com"
fails = []


def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + (" | " + str(extra) if extra else ""))
    if not cond:
        fails.append(name)


def login(u, p):
    r = requests.post(f"{BASE}/auth/login", json={"username": u, "password": p}, timeout=30)
    if r.status_code != 200:
        return None
    tok = r.json().get("access_token")
    return {"Authorization": f"Bearer {tok}"} if tok else None


admin = login("admin", "Admin@123")
inv1 = login("investigator", "Investigator@123")
inv2 = login("investigator2", "Investigator@1122")
check("live logins (admin + both investigators)", bool(admin and inv1 and inv2))

# 1. History: admin only
r = requests.get(f"{BASE}/assignments/history", headers=admin, timeout=30)
check("admin reads /assignments/history", r.status_code == 200 and isinstance(r.json(), list),
      f"{r.status_code} {r.text[:120]}")
r = requests.get(f"{BASE}/assignments/history", headers=inv1, timeout=30)
check("investigator1 history 403", r.status_code == 403, r.status_code)
r = requests.get(f"{BASE}/assignments/history", headers=inv2, timeout=30)
check("investigator2 history 403", r.status_code == 403, r.status_code)
r = requests.get(f"{BASE}/assignments/history", timeout=30)
check("anonymous history 401/403", r.status_code in (401, 403), r.status_code)

# 2. Transfer: reject-only probes (no state change on live)
r = requests.post(f"{BASE}/assignments/transfer",
                  json={"case_id": 1, "from_user_id": 2, "to_user_id": 2},
                  headers=admin, timeout=30)
check("admin transfer same-investigator 400 (JSON, not SPA)", r.status_code == 400
      and "application/json" in r.headers.get("content-type", ""),
      f"{r.status_code} {r.headers.get('content-type')} {r.text[:100]}")
r = requests.post(f"{BASE}/assignments/transfer",
                  json={"case_id": 1, "from_user_id": 2, "to_user_id": 3},
                  headers=inv1, timeout=30)
check("investigator transfer 403", r.status_code == 403, r.status_code)
r = requests.post(f"{BASE}/assignments/transfer",
                  json={"case_id": 1, "from_user_id": 2, "to_user_id": 3}, timeout=30)
check("anonymous transfer 401/403", r.status_code in (401, 403), r.status_code)

# 3. Default-deny seed: the demo case is NOT auto-assigned
r = requests.get(f"{BASE}/cases/", headers=inv1, timeout=30)
inv_cases = r.json() if r.status_code == 200 else []
check("seeded demo case not auto-granted to investigator",
      not any((c.get("case_number") or "") == "FC-LIVE-20261208" for c in inv_cases),
      len(inv_cases))
r = requests.get(f"{BASE}/cases/", headers=admin, timeout=30)
demo = next((c for c in r.json() if c.get("case_number") == "FC-LIVE-20261208"), None)
check("admin sees demo case with zero access holders",
      demo is not None and not demo.get("assigned_to") and not demo.get("shared_with_ids"),
      demo and (demo.get("assigned_to"), demo.get("shared_with_ids")))

# 4. Unassigned case stays closed to investigators (rejection = no mutation)
if demo:
    r = requests.get(f"{BASE}/cases/{demo['id']}", headers=inv1, timeout=30)
    check("investigator case GET on unassigned demo 403", r.status_code == 403, r.status_code)
    r = requests.get(f"{BASE}/evidence/{demo['id']}", headers=inv2, timeout=30)
    check("investigator2 evidence on unassigned demo 403", r.status_code == 403, r.status_code)
    r = requests.post(f"{BASE}/cases/{demo['id']}/feedback", headers=inv1,
                      json={"category": "Other", "description": "x"}, timeout=30)
    check("investigator feedback on unassigned demo 403", r.status_code == 403, r.status_code)

# 5. Notifications remain own-only
r = requests.get(f"{BASE}/notifications/", headers=inv1, timeout=30)
check("investigator notifications 200 (own rows)", r.status_code == 200, r.status_code)

print()
print("FAILURES:", len(fails))
for f in fails:
    print("  -", f)
print("LIVE ASSIGNMENT CHECK", "PASSED" if not fails else "FAILED")
raise SystemExit(1 if fails else 0)
