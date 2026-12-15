"""Sweep every backend endpoint the frontend uses; print status + short body."""
import json
import os
import urllib.error
import urllib.request

# Read-only sweep: override with SWEEP_BASE for a local stack (tests).
BASE = os.environ.get("SWEEP_BASE", "https://evidencefusion-api-6ggi.onrender.com")


def req(method, path, data=None, token=None, timeout=90):
    h = {"Accept": "application/json"}
    body = None
    if data is not None:
        body = json.dumps(data).encode()
        h["Content-Type"] = "application/json"
    if token:
        h["Authorization"] = f"Bearer {token}"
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
    print("LOGIN FAILED", s, b[:200])
    raise SystemExit(1)
print("login ok\n")

# find first case id
s, b = req("GET", "/cases/", token=token)
cases = json.loads(b.decode()) if s == 200 else []
case_id = cases[0]["id"] if cases else None
print(f"cases: {len(cases)} first_id={case_id}\n")

# find an evidence id
ev_id = None
if case_id:
    s, b = req("GET", f"/evidence/{case_id}", token=token)
    evs = json.loads(b.decode()) if s == 200 else []
    ev_id = evs[0]["id"] if evs else None
print(f"evidence: first_id={ev_id}\n")

CHECKS = [
    ("GET", "/health", None),
    ("GET", "/auth/me", None),
    ("GET", "/users/me", None),
    ("GET", "/users/preferences", None),
    ("GET", "/users/api-keys", None),
    ("GET", "/users/data-deletion-request", None),
    ("GET", "/cases/", None),
    ("GET", f"/cases/{case_id}" if case_id else "/cases/1", None),
    ("GET", f"/evidence/{case_id}" if case_id else "/evidence/1", None),
    ("GET", f"/evidence/{ev_id}/content" if ev_id else "/evidence/1/content", None),
    ("GET", f"/evidence/{ev_id}/correlations" if ev_id else "/evidence/1/correlations", None),
    ("GET", f"/anti-trace/{ev_id}/verify" if ev_id else "/anti-trace/1/verify", None),
    ("GET", f"/anti-trace/case/{case_id}/verify-all" if case_id else "/anti-trace/case/1/verify-all", None),
    ("GET", f"/threat-replay/case/{case_id}/timeline" if case_id else "/threat-replay/case/1/timeline", None),
    ("GET", f"/threat-replay/case/{case_id}/mitre" if case_id else "/threat-replay/case/1/mitre", None),
    ("GET", f"/investigation/case/{case_id}/summary" if case_id else "/investigation/case/1/summary", None),
    ("GET", "/audit/", None),
]

results = []
for method, path, data in CHECKS:
    s, b = req(method, path, data, token=token)
    snippet = b[:160].decode("utf-8", "replace").replace("\n", " ")
    ok = 200 <= s < 300
    results.append((ok, s, path, snippet))
    print(f"[{'OK ' if ok else 'ERR'}] {s} {path}\n       {snippet}")

bad = [r for r in results if not r[0]]
print(f"\n{len(results) - len(bad)}/{len(results)} endpoints OK")
if bad:
    print("FAILING:")
    for _, s, path, _ in bad:
        print(f"  {s} {path}")
