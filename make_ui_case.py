"""Create (or reuse) a case for the UI upload test."""
import json
import urllib.request
import urllib.error

BASE = "http://127.0.0.1:8000"
CASE_NUMBER = "FC-UI-TEST-20261208"


def req(method, path, data=None, headers=None):
    r = urllib.request.Request(
        BASE + path,
        data=json.dumps(data).encode() if data is not None else None,
        headers={"Content-Type": "application/json", **(headers or {})},
        method=method,
    )
    try:
        with urllib.request.urlopen(r, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")


s, d = req("POST", "/auth/login", {"username": "admin", "password": "Admin@123"})
token = d.get("access_token")
if not token:
    print("login failed:", d)
    raise SystemExit(1)
H = {"Authorization": f"Bearer {token}"}

s, d = req("GET", "/cases/", headers=H)
existing = next((c for c in d if c.get("case_number") == CASE_NUMBER), None)
if existing:
    print(f"reuse case id={existing['id']}")
else:
    s, d = req("POST", "/cases/", {
        "case_number": CASE_NUMBER,
        "title": "UI Upload Verification - Case Study Documents",
        "description": "Every one of the ten case-study documents is uploaded "
                       "through the browser UI to verify the drag-drop path.",
    }, headers=H)
    print(f"created case id={d.get('id')} status={s}")

# list current evidence for that case
s, d = req("GET", "/cases/", headers=H)
case = next(c for c in d if c.get("case_number") == CASE_NUMBER)
s, ev = req("GET", f"/evidence/{case['id']}", headers=H)
print(f"case_id={case['id']} evidence_now={len(ev) if isinstance(ev, list) else ev}")
print("TOKEN_READY")
