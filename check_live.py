"""Read-only liveness check: does the seeded case + its 10 documents still exist?"""
import json
import sys
import urllib.error
import urllib.request

BASE = "https://evidencefusion-api-6ggi.onrender.com"


def req(method, path, data=None, headers=None, timeout=120):
    h = {"Accept": "application/json"}
    if headers:
        h.update(headers)
    body = json.dumps(data).encode() if data is not None else None
    if body:
        h["Content-Type"] = "application/json"
    r = urllib.request.Request(BASE + path, data=body, headers=h, method=method)
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()
    except Exception as e:
        return 0, str(e).encode()


s, b = req("POST", "/auth/login", {"username": "admin", "password": "Admin@123"})
try:
    token = json.loads(b.decode())["access_token"]
except Exception:
    print(f"LOGIN FAILED ({s}): {b[:200].decode('utf-8', 'replace')}")
    sys.exit(2)
AUTH = {"Authorization": f"Bearer {token}"}

s, b = req("GET", "/cases/", headers=AUTH)
cases = json.loads(b.decode()) if s == 200 else []
target = [c for c in cases if c.get("case_number") == "FC-LIVE-20261208"]
if not target:
    print(f"SEEDED CASE MISSING (cases now: {len(cases)}) -> DB was wiped")
    sys.exit(1)

case_id = target[0]["id"]
s, b = req("GET", f"/evidence/{case_id}", headers=AUTH)
items = json.loads(b.decode()) if s == 200 else []
print(f"case id={case_id} present; evidence count={len(items)} (HTTP {s})")
if len(items) < 10:
    print("PARTIAL: fewer than 10 documents -> re-seed needed")
    sys.exit(1)
print("DATA INTACT: 10/10 case-study documents live on Render")
