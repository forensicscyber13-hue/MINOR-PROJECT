"""End-to-end API test: login -> create case -> upload 10 documents -> read content."""
import json
import sys
import time
from pathlib import Path

import urllib.request
import urllib.error
import uuid

BASE = "http://127.0.0.1:8000"
DOCS = Path(__file__).resolve().parent / "Forensic_Case_Studies"
TOKEN = None


def req(method, path, data=None, raw=None, headers=None, timeout=60):
    url = BASE + path
    h = {"Accept": "application/json"}
    if headers:
        h.update(headers)
    body = None
    if raw is not None:
        body = raw
        h.update(headers or {})
    elif data is not None:
        body = json.dumps(data).encode("utf-8")
        h["Content-Type"] = "application/json"
    r = urllib.request.Request(url, data=body, headers=h, method=method)
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()
    except Exception as e:
        return 0, str(e).encode()


def j(status, body):
    try:
        return status, json.loads(body.decode("utf-8"))
    except Exception:
        return status, {"_raw": body[:400].decode("utf-8", "replace")}


# ---- login ----------------------------------------------------------------
s, b = req("POST", "/auth/login", {"username": "admin", "password": "Admin@123"})
s, d = j(s, b)
if "access_token" not in d:
    print("LOGIN FAILED:", d)
    sys.exit(1)
TOKEN = d["access_token"]
AUTH = {"Authorization": f"Bearer {TOKEN}"}
print(f"login ok (role from token)")

# ---- case -----------------------------------------------------------------
stamp = time.strftime("%Y%m%d")
case_number = f"FC-DEMO-{stamp}"
# Reuse the case from a previous run so the test is repeatable.
s, b = req("GET", "/cases/", headers=AUTH)
s, d = j(s, b)
existing = None
if s == 200 and isinstance(d, list):
    existing = next((c for c in d if c.get("case_number") == case_number), None)
if existing:
    case_id = existing["id"]
    print(f"reusing case id={case_id} number={case_number}")
else:
    s, b = req("POST", "/cases/", {
        "case_number": case_number,
        "title": "Forensic Case Study Document Verification",
        "description": "Ten fictional case-study documents ingested to verify "
                       "extraction, structured parsing and graph derivation.",
    }, headers=AUTH)
    s, d = j(s, b)
    if s not in (200, 201):
        print("CASE CREATE FAILED:", s, d)
        sys.exit(1)
    case_id = d["id"]
    print(f"case created id={case_id} number={d.get('case_number')}")

# ---- upload ---------------------------------------------------------------
files = sorted(p for p in DOCS.glob("*.docx") if p.name != "Master_Index.docx")

# Skip documents already ingested in a previous run.
s, b = req("GET", f"/evidence/{case_id}", headers=AUTH)
s, existing_ev = j(s, b)
already = {}
if s == 200 and isinstance(existing_ev, list):
    already = {e["original_filename"]: e for e in existing_ev}
print(f"\n{len(files)} documents to upload ({len(already)} already ingested)...\n")

boundary = "----efboundary" + uuid.uuid4().hex
results = []
for p in files:
    if p.name in already:
        ev = already[p.name]
        results.append({"file": p.name, "status": 200, "ok": True,
                        "evidence_id": ev.get("id"),
                        "sha256": (ev.get("sha256") or "")[:16],
                        "detail": "already ingested"})
        print(f"  [SKIP] already ingested id={ev.get('id')} {p.name}")
        continue
    body = bytearray()
    body += f"--{boundary}\r\n".encode()
    body += f'Content-Disposition: form-data; name="file"; filename="{p.name}"\r\n'.encode()
    body += b"Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n"
    body += p.read_bytes()
    body += f"\r\n--{boundary}--\r\n".encode()
    s, b = req("POST", f"/evidence/{case_id}/upload", raw=bytes(body),
               headers={"Authorization": f"Bearer {TOKEN}",
                        "Content-Type": f"multipart/form-data; boundary={boundary}"})
    s, d = j(s, b)
    ok = s in (200, 201)
    results.append({"file": p.name, "status": s, "ok": ok,
                    "evidence_id": d.get("evidence_id"),
                    "sha256": (d.get("sha256") or "")[:16],
                    "detail": d.get("detail")})
    print(f"  [{'OK ' if ok else 'ERR'}] {s} {p.name}")
    if not ok:
        print(f"         {d}")

# ---- read content ---------------------------------------------------------
print("\nreading content back...\n")
REQUIRED = ["Case ID", "Case Title", "Case Background", "Incident Description",
            "Crime Scene Details", "Evidence Collected", "Forensic Examination Required",
            "Investigation Procedure", "Tools and Techniques Used", "Forensic Findings",
            "Evidence Analysis", "Conclusion", "Case Status"]

summary = []
for r in results:
    if not r["ok"] or not r.get("evidence_id"):
        summary.append({**r, "content": "NOT TESTED", "problems": ["upload failed"]})
        continue
    s, b = req("GET", f"/evidence/{r['evidence_id']}/content", headers=AUTH, timeout=60)
    s, d = j(s, b)
    problems = []
    if s != 200:
        problems.append(f"HTTP {s}: {d.get('detail')}")
    else:
        if not d.get("extracted"):
            problems.append(f"no text: {d.get('error')}")
        cs = d.get("case_study")
        if not d.get("is_case_study") or not cs:
            problems.append("not parsed as case study")
        else:
            missing = [h for h in REQUIRED if h not in cs.get("section_headings", [])]
            if missing:
                problems.append(f"missing sections {missing}")
            for field, label in [("case_id", "Case ID"), ("title", "title"),
                                 ("conclusion", "conclusion"), ("status", "status")]:
                if not cs.get(field):
                    problems.append(f"empty {label}")
            if not cs.get("evidence_items"):
                problems.append("no evidence items")
            if not cs.get("findings"):
                problems.append("no findings")
            g = d.get("graph") or {}
            if not g.get("nodes"):
                problems.append("no graph")
            if d.get("sha256") != r["sha256"] + "" and not d.get("sha256", "").startswith(r["sha256"]):
                problems.append("sha256 mismatch between list and content")
        if d.get("error"):
            problems.append(f"extractor error: {d['error']}")

    status = "PASS" if not problems else "FAIL"
    summary.append({
        "file": r["file"], "evidence_id": r["evidence_id"], "status": status,
        "problems": problems,
        "case_id": (d.get("case_study") or {}).get("case_id"),
        "title": (d.get("case_study") or {}).get("title"),
        "category": (d.get("case_study") or {}).get("category"),
        "chars": d.get("text_length"),
        "sections": len((d.get("case_study") or {}).get("section_headings", [])),
        "evidence_items": len((d.get("case_study") or {}).get("evidence_items", [])),
        "findings": len((d.get("case_study") or {}).get("findings", [])),
        "graph": (d.get("graph") or {}).get("counts"),
        "extractor": d.get("extractor"),
    })
    print(f"  [{status}] {r['file']}")
    print(f"         case={summary[-1]['case_id']} sections={summary[-1]['sections']} "
          f"items={summary[-1]['evidence_items']} findings={summary[-1]['findings']} "
          f"graph={summary[-1]['graph']} chars={summary[-1]['chars']}")
    for pr in problems:
        print(f"         !! {pr}")

passed = sum(1 for s in summary if s["status"] == "PASS")
print(f"\n{'='*70}")
print(f"uploaded: {sum(1 for r in results if r['ok'])}/{len(results)}")
print(f"content PASS: {passed}/{len(summary)}")

Path("api_test_report.json").write_text(
    json.dumps({"case_id": case_id, "results": summary}, indent=2), encoding="utf-8")
print("wrote api_test_report.json")
sys.exit(0 if passed == len(summary) else 1)
