"""Live Render end-to-end: login -> case -> upload 10 docs -> read content."""
import json
import sys
import time
import uuid
import urllib.request
import urllib.error
from pathlib import Path

BASE = "https://evidencefusion-api-6ggi.onrender.com"
DOCS = Path(__file__).resolve().parent / "Forensic_Case_Studies"


def req(method, path, data=None, raw=None, headers=None, timeout=120):
    h = {"Accept": "application/json"}
    if headers:
        h.update(headers)
    body = None
    if raw is not None:
        body = raw
    elif data is not None:
        body = json.dumps(data).encode()
        h["Content-Type"] = "application/json"
    r = urllib.request.Request(BASE + path, data=body, headers=h, method=method)
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()
    except Exception as e:
        return 0, str(e).encode()


def j(s, b):
    try:
        return s, json.loads(b.decode())
    except Exception:
        return s, {"_raw": b[:300].decode("utf-8", "replace")}


s, b = req("POST", "/auth/login", {"username": "admin", "password": "Admin@123"})
s, d = j(s, b)
if "access_token" not in d:
    print("LOGIN FAILED:", d)
    sys.exit(1)
AUTH = {"Authorization": f"Bearer {d['access_token']}"}
print("login ok")

case_number = "FC-LIVE-20261208"
# Reuse the case if the backend already auto-seeded it at startup (main.py
# seed_case_studies) — otherwise we would create a duplicate every run.
s, b = req("GET", "/cases/", headers=AUTH)
cases = j(s, b)[1]
existing = [c for c in (cases if isinstance(cases, list) else [])
            if c.get("case_number") == case_number]
if existing:
    case_id = existing[0]["id"]
    s, b = req("GET", f"/evidence/{case_id}", headers=AUTH)
    items = j(s, b)[1]
    items = items if isinstance(items, list) else []
    # filename -> evidence id, so already-ingested docs are re-verified below
    have = {e.get("original_filename"): e.get("id") for e in items}
    print(f"reusing existing case id={case_id} ({len(have)} documents already present)")
else:
    have = {}
    s, b = req("POST", "/cases/", {
        "case_number": case_number,
        "title": "Live Verification - Forensic Case Study Documents",
        "description": "Ten case-study documents ingested on the deployed backend.",
    }, headers=AUTH)
    s, d = j(s, b)
    if s not in (200, 201):
        print("CASE FAILED:", s, d)
        sys.exit(1)
    case_id = d["id"]
    print(f"case created id={case_id}")

files = sorted(p for p in DOCS.glob("*.docx") if p.name != "Master_Index.docx")
boundary = "----live" + uuid.uuid4().hex
uploaded = []
for p in files:
    if p.name in have:
        uploaded.append((p.name, True, have[p.name], None))
        print(f"  [SKIP] {p.name} (already ingested)")
        continue
    body = bytearray()
    body += f"--{boundary}\r\n".encode()
    body += f'Content-Disposition: form-data; name="file"; filename="{p.name}"\r\n'.encode()
    body += b"Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n"
    body += p.read_bytes()
    body += f"\r\n--{boundary}--\r\n".encode()
    s, b = req("POST", f"/evidence/{case_id}/upload", raw=bytes(body),
               headers={"Authorization": AUTH["Authorization"],
                        "Content-Type": f"multipart/form-data; boundary={boundary}"})
    s, d = j(s, b)
    ok = s in (200, 201)
    uploaded.append((p.name, ok, d.get("evidence_id"), d.get("detail")))
    print(f"  [{'OK ' if ok else 'ERR'}] {s} {p.name}")
    if not ok:
        print("        ", d)

REQUIRED = ["Case ID", "Case Title", "Case Background", "Incident Description",
            "Crime Scene Details", "Evidence Collected", "Forensic Examination Required",
            "Investigation Procedure", "Tools and Techniques Used", "Forensic Findings",
            "Evidence Analysis", "Conclusion", "Case Status"]

print("\ncontent check:")
passed = 0
rows = []
for name, ok, ev_id, detail in uploaded:
    if not ok or not ev_id:
        rows.append({"file": name, "status": "FAIL", "problems": ["upload failed"]})
        continue
    s, b = req("GET", f"/evidence/{ev_id}/content", headers=AUTH)
    s, d = j(s, b)
    probs = []
    if s != 200:
        probs.append(f"HTTP {s}: {d.get('detail')}")
    else:
        cs = d.get("case_study") or {}
        if not d.get("extracted"):
            probs.append(f"no text: {d.get('error')}")
        if not d.get("is_case_study"):
            probs.append("not parsed")
        else:
            miss = [h for h in REQUIRED if h not in cs.get("section_headings", [])]
            if miss:
                probs.append(f"missing {miss}")
            for f in ("case_id", "title", "conclusion", "status", "category"):
                if not cs.get(f):
                    probs.append(f"empty {f}")
            if not cs.get("findings"):
                probs.append("no findings")
            if not cs.get("evidence_items"):
                probs.append("no items")
        if not (d.get("graph") or {}).get("nodes"):
            probs.append("no graph")
        if d.get("error"):
            probs.append(f"extract error: {d['error']}")
    st = "PASS" if not probs else "FAIL"
    if st == "PASS":
        passed += 1
    cs = d.get("case_study") or {}
    print(f"  [{st}] {cs.get('case_id')} | {cs.get('category')} | sections={len(cs.get('section_headings', []))} "
          f"findings={len(cs.get('findings', []))} graph={(d.get('graph') or {}).get('counts')}")
    for p in probs:
        print("        !!", p)
    rows.append({"file": name, "evidence_id": ev_id, "status": st, "problems": probs,
                 "case_id": cs.get("case_id"), "title": cs.get("title"),
                 "category": cs.get("category")})

print(f"\nuploaded {sum(1 for _, ok, _, _ in uploaded if ok)}/{len(files)}; content PASS {passed}/{len(files)}")
Path("live_test_report.json").write_text(json.dumps({"case_id": case_id, "results": rows}, indent=2), encoding="utf-8")
print("wrote live_test_report.json")
sys.exit(0 if passed == len(files) else 1)
