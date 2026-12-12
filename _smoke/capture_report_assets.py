"""Capture real evidence metadata + live screenshots for the report."""
import json
import os
import sys
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
BASE = "https://evidencefusion-api-6ggi.onrender.com"
HERE = os.path.dirname(os.path.abspath(__file__))
FIGS = os.path.join(HERE, "figs")
os.makedirs(FIGS, exist_ok=True)


def post(path, data):
    req = urllib.request.Request(BASE + path, data=json.dumps(data).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.loads(r.read().decode())


def get(path, token):
    req = urllib.request.Request(BASE + path, headers={"Authorization": "Bearer " + token})
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.loads(r.read().decode())


tok = post("/auth/login", {"username": "admin", "password": "Admin@123"})["access_token"]
cases = get("/cases/", tok)
case = [c for c in cases if c["case_number"] == "FC-LIVE-20261208"][0]
ev = get(f"/evidence/{case['id']}", tok)
rows = []
for e in ev:
    c = get(f"/evidence/{e['id']}/content", tok)
    cs = c.get("case_study") or {}
    rows.append({
        "evidence_id": e["id"],
        "filename": e["original_filename"],
        "size_kb": round(e["file_size"] / 1024, 1),
        "sha256": e["sha256"],
        "case_id": cs.get("case_id"),
        "title": cs.get("title"),
        "category": cs.get("category"),
        "sections": len(cs.get("section_headings") or []),
        "findings": len(cs.get("findings") or []),
    })
with open(os.path.join(HERE, "evidence_meta.json"), "w", encoding="utf-8") as fh:
    json.dump(rows, fh, indent=2)
print(f"metadata: {len(rows)} records")
for r in rows:
    print(f"  {r['case_id']} | {r['category']} | {r['size_kb']} KB | sections={r['sections']} findings={r['findings']}")

# ---------------- screenshots ----------------
from playwright.sync_api import sync_playwright

EXE = "C:\\Users\\ABHISHEK\\AppData\\Local\\ms-playwright\\chromium-1248\\chrome-win64\\chrome.exe"
SITE = "https://minor-project-8i9f.netlify.app"

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=EXE, headless=True)
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    pg = ctx.new_page()

    pg.goto(SITE + "/login", wait_until="networkidle", timeout=60000)
    pg.wait_for_timeout(1200)
    # accept cookie banner so it does not cover later shots
    try:
        pg.click('button:has-text("Accept")', timeout=3000)
        pg.wait_for_timeout(500)
    except Exception:
        pass
    pg.screenshot(path=os.path.join(FIGS, "fig4_login.png"))
    print("shot: login")

    pg.fill('input[placeholder="Enter your username or email"]', "admin")
    pg.fill('input[placeholder="Enter your password"]', "Admin@123")
    pg.click("button[type=submit]")
    pg.wait_for_url("dashboard", timeout=45000)
    pg.wait_for_timeout(2500)
    pg.screenshot(path=os.path.join(FIGS, "fig5_dashboard.png"))
    print("shot: dashboard")

    pg.goto(SITE + "/evidence-fusion", wait_until="networkidle", timeout=60000)
    pg.wait_for_timeout(5000)
    pg.screenshot(path=os.path.join(FIGS, "fig6_graph.png"))
    print("shot: graph")

    pg.goto(SITE + "/threat-replay", wait_until="networkidle", timeout=60000)
    pg.wait_for_timeout(3500)
    pg.screenshot(path=os.path.join(FIGS, "fig7_threatreplay.png"))
    print("shot: threat-replay")

    pg.goto(SITE + "/anti-trace", wait_until="networkidle", timeout=60000)
    pg.wait_for_timeout(3500)
    pg.screenshot(path=os.path.join(FIGS, "fig8_antitrace.png"))
    print("shot: anti-trace")

    b.close()

for n in sorted(os.listdir(FIGS)):
    print(n, os.path.getsize(os.path.join(FIGS, n)))
