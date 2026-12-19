"""End-to-end API test of the 15-section report system (item 9 matrix).

Covers the specification's 12 verification points plus dashboard stats:
submission -> upload -> review -> assignment -> module runs -> saved
results -> draft report (15 sections) -> approval workflow -> PDF ->
release -> investigator access / IDOR rejection -> feedback -> versions ->
revocation -> stats. Run against TARGET (default: live deployment).
"""
import os
import sys
import io

import requests

TARGET = os.environ.get("TARGET", "https://evidencefusion-api-6ggi.onrender.com").rstrip("/")
PYTHON = sys.stdout

ADMIN = ("admin", "Admin@123")
INV1 = ("investigator", "Investigator@123")
INV2 = ("investigator2", "Investigator@1122")

PASS = 0
FAIL = 0
FAILURES = []


def check(name, cond, extra=""):
    global PASS, FAIL
    if cond:
        PASS += 1
        print(f"  PASS  {name}")
    else:
        FAIL += 1
        FAILURES.append(name)
        print(f"  FAIL  {name}  {extra}")


def login(creds):
    r = requests.post(f"{TARGET}/auth/login",
                      json={"username": creds[0], "password": creds[1]},
                      timeout=60)
    if r.status_code != 200:
        return None, r
    return {"Authorization": f"Bearer {r.json()['access_token']}"}, r


def main():
    print(f"TARGET = {TARGET}")

    admin, _ = login(ADMIN)
    inv1, _ = login(INV1)
    inv2, _ = login(INV2)
    check("admin login", bool(admin))
    check("investigator1 login", bool(inv1))
    check("investigator2 login", bool(inv2))

    # ------------------------------------------------------------------
    # 1. Submission (investigator) with evidence
    # ------------------------------------------------------------------
    print("\n-- 1. Case submission + evidence --")
    # requests: multiple files under the SAME field name -> list of tuples
    files = [
        ("files", ("smoke_note.txt",
                   io.BytesIO(b"EvidenceFusion smoke test note 2026"),
                   "text/plain")),
        ("files", ("smoke_log.csv",
                   io.BytesIO(b"time,event\n2026-12-19T10:00:00Z,login\n"
                              b"2026-12-19T10:05:00Z,file_access\n"),
                   "text/csv")),
    ]
    data = {
        "title": "Report System Smoke Test Case",
        "nature_of_investigation": "Data breach examination",
        "investigation_request": "Examine submitted artifacts for integrity "
                                 "and reconstruct the activity sequence.",
        "case_details": "Two small artifacts submitted by the investigator.",
        "remarks": "Automated end-to-end verification.",
    }
    r = requests.post(f"{TARGET}/cases/submit", headers=inv1,
                      data=data, files=files, timeout=120)
    check("submit case with 2 evidence files", r.status_code == 200,
          f"{r.status_code} {r.text[:200]}")
    if r.status_code != 200:
        print("cannot continue without a case"); return 1
    body = r.json()
    case = body["case"]
    case_id = case["id"]
    case_number = case["case_number"]
    check("case got a unique Case ID", bool(case_number) and
          case_number.startswith("SUB-"), case_number)
    check("both evidence files ingested", body.get("evidence_uploaded") == 2,
          body)
    check("submission starts awaiting review (not completed)",
          case["status"] == "pending_review", case["status"])

    # ------------------------------------------------------------------
    # 2. Admin review + assignment (grant inv1 only)
    # ------------------------------------------------------------------
    print("\n-- 2. Admin review + assignment --")
    new_number = f"RPT-SMOKE-{case_number[-6:]}"
    r = requests.post(f"{TARGET}/cases/{case_id}/review", headers=admin,
                      json={"action": "accept", "case_number": new_number,
                            "note": "Accepted for examination."},
                      timeout=60)
    check("admin accepts the case", r.status_code == 200,
          f"{r.status_code} {r.text[:160]}")
    case_number = new_number

    # resolve investigator ids dynamically (never assume them)
    r_users = requests.get(f"{TARGET}/users/", headers=admin, timeout=60)
    users = r_users.json() if r_users.status_code == 200 else []
    inv1_id = next((u["id"] for u in users if u["username"] == "investigator"), None)
    inv2_id = next((u["id"] for u in users if u["username"] == "investigator2"), None)
    check("resolved investigator accounts", bool(inv1_id) and bool(inv2_id),
          users)

    # The submitter gains access ONLY through explicit assignment (share
    # is reserved for second investigators — server rejects the owner).
    r = requests.post(f"{TARGET}/cases/{case_id}/assign", headers=admin,
                      json={"user_id": inv1_id}, timeout=60)
    check("assign investigator1 explicitly", r.status_code == 200,
          f"{r.status_code} {r.text[:160]}")

    # investigator2 was NEVER granted: submission must not auto-assign
    r = requests.get(f"{TARGET}/cases/", headers=inv2, timeout=60)
    check("investigator2 cannot see the unassigned case",
          r.status_code == 200 and all(c["id"] != case_id for c in r.json()),
          r.status_code)

    # ------------------------------------------------------------------
    # 3. Evidence examination + module runs persisted
    # ------------------------------------------------------------------
    print("\n-- 3. Module runs saved against Case ID --")
    modules = ["anti_trace", "threat_replay", "evidence_fusion"]
    runs = {}
    for m in modules:
        r = requests.post(f"{TARGET}/cases/{case_id}/analyses/{m}",
                          headers=admin, timeout=120)
        check(f"run {m}", r.status_code == 200,
              f"{r.status_code} {r.text[:200]}")
        if r.status_code == 200:
            runs[m] = r.json()

    check("anti_trace executed with per-item results",
          runs.get("anti_trace", {}).get("status") == "executed"
          and len(runs.get("anti_trace", {}).get("results", [])) == 2,
          runs.get("anti_trace"))
    check("threat_replay NOT applicable with reason (no events)",
          runs.get("threat_replay", {}).get("status") == "not_applicable"
          and bool(runs.get("threat_replay", {}).get("error")),
          runs.get("threat_replay"))
    check("evidence_fusion executed (>=2 items)",
          runs.get("evidence_fusion", {}).get("status") == "executed",
          runs.get("evidence_fusion"))

    r = requests.get(f"{TARGET}/cases/{case_id}/analyses", headers=inv1,
                     timeout=60)
    check("assigned investigator reads saved runs",
          r.status_code == 200 and len(r.json()) == 3, r.status_code)
    r = requests.get(f"{TARGET}/cases/{case_id}/analyses", headers=inv2,
                     timeout=60)
    check("unassigned investigator blocked from analyses",
          r.status_code in (403, 404), r.status_code)
    r = requests.post(f"{TARGET}/cases/{case_id}/analyses/anti_trace",
                      headers=inv1, timeout=60)
    check("investigator cannot run modules (admin only)",
          r.status_code == 403, r.status_code)

    # ------------------------------------------------------------------
    # 4. Draft report generation — 15 sections, real data
    # ------------------------------------------------------------------
    print("\n-- 4. Draft report (15 sections from saved data) --")
    r = requests.post(f"{TARGET}/cases/{case_id}/reports/generate",
                      headers=admin, json={}, timeout=180)
    check("generate draft report", r.status_code == 200,
          f"{r.status_code} {r.text[:300]}")
    if r.status_code != 200:
        print("cannot continue without a report"); return 1
    rep = r.json()
    rep_id = rep["id"]
    sections = rep.get("sections") or []
    expected_titles = [
        "Case Identification", "Executive Summary",
        "Investigation Request & Scope", "Evidence Inventory",
        "Chain of Custody", "Methodology & Tools",
        "Evidence Examination Findings", "Integrity / AntiTrace Verification",
        "Threat Timeline Reconstruction", "MITRE ATT&CK Mapping",
        "Evidence Correlation Analysis", "AI Investigation Summary",
        "Module Execution Status", "Findings & Conclusions",
        "Recommendations & Appendix",
    ]
    check("report has exactly 15 sections", len(sections) == 15, len(sections))
    got_titles = [s["title"].split(". ", 1)[-1] for s in sections]
    check("sections in the specified order",
          got_titles == expected_titles, got_titles)
    check("report status is draft",
          rep["status"] == "draft", rep["status"])
    check("report linked to the correct Case ID",
          rep["case_id"] == case_id and rep["case_number"] == case_number,
          (rep["case_id"], rep["case_number"]))

    # real data present: case number, evidence filename in inventory
    inv_section = next(s for s in sections if s["id"] == 4)
    inv_text = str(inv_section["blocks"])
    check("inventory contains the uploaded evidence filenames",
          "smoke_note.txt" in inv_text and "smoke_log.csv" in inv_text,
          inv_text[:200])
    mod_section = next(s for s in sections if s["id"] == 13)
    mod_text = str(mod_section["blocks"])
    check("module status shows AntiTrace Executed",
          "Executed" in mod_text, mod_text[:300])
    check("module status shows ThreatReplay Not Applicable",
          "Not Applicable" in mod_text, mod_text[:300])
    mitre_section = next(s for s in sections if s["id"] == 10)
    mitre_text = str(mitre_section["blocks"])
    check("MITRE section is honest (no mapping / not applicable)",
          "No reliable MITRE" in mitre_text or "Not Applicable" in mitre_text,
          mitre_text[:200])
    check("PDF file produced", (rep.get("file_size") or 0) > 1000, rep.get("file_size"))
    check("PDF hash recorded", bool(rep.get("sha256")), rep.get("sha256"))

    # investigator must NOT see the draft
    r = requests.get(f"{TARGET}/reports/{rep_id}", headers=inv1, timeout=60)
    check("assigned investigator cannot read a draft report",
          r.status_code == 403, r.status_code)
    r = requests.get(f"{TARGET}/cases/{case_id}/reports", headers=inv1,
                     timeout=60)
    check("draft hidden from investigator case-report list",
          r.status_code == 200 and r.json() == [], r.text[:160])

    # ------------------------------------------------------------------
    # 5. Approval workflow (server-validated transitions)
    # ------------------------------------------------------------------
    print("\n-- 5. Approval workflow --")
    r = requests.post(f"{TARGET}/reports/{rep_id}/release", headers=admin,
                      json={}, timeout=60)
    check("cannot release a draft (state machine)",
          r.status_code == 409, r.status_code)
    r = requests.post(f"{TARGET}/reports/{rep_id}/approve", headers=admin,
                      json={}, timeout=60)
    check("cannot approve before submission", r.status_code == 409,
          r.status_code)
    r = requests.post(f"{TARGET}/reports/{rep_id}/submit-for-approval",
                      headers=admin, json={"note": "Content verified."},
                      timeout=60)
    check("submit for approval -> pending_approval",
          r.status_code == 200 and r.json()["status"] == "pending_approval",
          f"{r.status_code} {r.text[:160]}")
    r = requests.post(f"{TARGET}/reports/{rep_id}/approve", headers=admin,
                      json={"note": "15 sections verified against saved outputs."},
                      timeout=60)
    check("approve -> approved",
          r.status_code == 200 and r.json()["status"] == "approved",
          f"{r.status_code} {r.text[:160]}")
    r = requests.post(f"{TARGET}/reports/{rep_id}/release", headers=admin,
                      json={}, timeout=60)
    check("release -> released",
          r.status_code == 200 and r.json()["status"] == "released",
          f"{r.status_code} {r.text[:160]}")
    if r.status_code == 200:
        rep = r.json()
    check("release stamps released_by/at",
          bool(rep.get("released_at")) and bool(rep.get("released_by_username")),
          rep.get("released_at"))

    # ------------------------------------------------------------------
    # 6. Investigator access to the released report + PDF
    # ------------------------------------------------------------------
    print("\n-- 6. Released report access --")
    r = requests.get(f"{TARGET}/reports/{rep_id}", headers=inv1, timeout=60)
    check("assigned investigator reads released report",
          r.status_code == 200 and len(r.json().get("sections", [])) == 15,
          r.status_code)
    r = requests.get(f"{TARGET}/reports/{rep_id}/download", headers=inv1,
                     timeout=120)
    check("assigned investigator downloads PDF",
          r.status_code == 200 and r.content[:5] == b"%PDF-",
          f"{r.status_code} {r.content[:16]!r}")
    r = requests.get(f"{TARGET}/reports/{rep_id}", headers=inv2, timeout=60)
    check("unassigned investigator blocked by direct URL (403/404)",
          r.status_code in (403, 404), r.status_code)
    r = requests.get(f"{TARGET}/reports/{rep_id}/download", headers=inv2,
                     timeout=60)
    check("unassigned investigator blocked from PDF download",
          r.status_code in (403, 404), r.status_code)
    r = requests.get(f"{TARGET}/cases/{case_id}/detail", headers=inv2,
                     timeout=60)
    check("unassigned investigator blocked from case detail",
          r.status_code in (403, 404), r.status_code)
    r = requests.get(f"{TARGET}/reports/{rep_id}")
    check("report id alone grants nothing (no token)",
          r.status_code == 401, r.status_code)

    # ------------------------------------------------------------------
    # 7. Feedback on the released report
    # ------------------------------------------------------------------
    print("\n-- 7. Feedback --")
    r = requests.post(f"{TARGET}/cases/{case_id}/feedback", headers=inv1,
                      json={"category": "Report Content",
                            "description": "Sections verified; hashes match "
                                           "the uploaded artifacts.",
                            "report_id": rep_id}, timeout=60)
    check("assigned investigator files feedback on released report",
          r.status_code == 200, f"{r.status_code} {r.text[:200]}")

    # ------------------------------------------------------------------
    # 8. Regenerate -> revised version; version history keeps v1
    # ------------------------------------------------------------------
    print("\n-- 8. Version history --")
    r = requests.post(f"{TARGET}/cases/{case_id}/reports/generate",
                      headers=admin, json={}, timeout=180)
    check("regenerate after release creates a NEW draft version",
          r.status_code == 200 and r.json()["version"] == 2
          and r.json()["status"] == "draft",
          f"{r.status_code} {r.text[:200]}")
    v2_id = r.json()["id"]
    r = requests.get(f"{TARGET}/cases/{case_id}/reports", headers=admin,
                     timeout=60)
    versions = [x["version"] for x in r.json()]
    check("version history keeps v1 and v2", sorted(versions) == [1, 2],
          versions)
    r = requests.get(f"{TARGET}/reports/{rep_id}/download", headers=admin,
                     timeout=120)
    check("previous version v1 still downloadable",
          r.status_code == 200 and r.content[:5] == b"%PDF-", r.status_code)
    r = requests.get(f"{TARGET}/cases/{case_id}/reports", headers=inv1,
                     timeout=60)
    check("investigator still sees only the released v1",
          r.status_code == 200 and [x["version"] for x in r.json()] == [1],
          r.text[:200])

    # Re-release flow for v2: submit -> approve -> release (revised cycle)
    r = requests.post(f"{TARGET}/reports/{v2_id}/submit-for-approval",
                      headers=admin, json={}, timeout=60)
    r = requests.post(f"{TARGET}/reports/{v2_id}/approve", headers=admin,
                      json={}, timeout=60)
    r = requests.post(f"{TARGET}/reports/{v2_id}/release", headers=admin,
                      json={}, timeout=60)
    check("v2 completes submit -> approve -> release",
          r.status_code == 200 and r.json()["status"] == "released",
          f"{r.status_code} {r.text[:160]}")

    # ------------------------------------------------------------------
    # 9. Dashboard stats (8 counters) + case detail aggregates
    # ------------------------------------------------------------------
    print("\n-- 9. Dashboard stats --")
    r = requests.get(f"{TARGET}/dashboard/stats", headers=admin, timeout=60)
    check("admin stats endpoint", r.status_code == 200, r.status_code)
    admin_counters = r.json().get("counters", []) if r.status_code == 200 else []
    check("admin sees exactly 8 counters", len(admin_counters) == 8,
          len(admin_counters))
    keys = [c["key"] for c in admin_counters]
    check("admin counter keys", keys == [
        "total_cases", "pending_review", "under_examination", "evidence_items",
        "reports_released", "reports_awaiting_approval", "active_assignments",
        "analysis_runs"], keys)
    r = requests.get(f"{TARGET}/dashboard/stats", headers=inv1, timeout=60)
    inv_counters = r.json().get("counters", []) if r.status_code == 200 else []
    check("investigator sees exactly 8 scoped counters",
          r.status_code == 200 and len(inv_counters) == 8, r.status_code)

    r = requests.get(f"{TARGET}/cases/{case_id}/detail", headers=admin,
                     timeout=60)
    check("case detail aggregate", r.status_code == 200, r.status_code)
    if r.status_code == 200:
        det = r.json()
        check("detail carries evidence + analyses + reports + feedback + activity",
              len(det["evidence"]) == 2 and len(det["analyses"]) == 3
              and len(det["reports"]) == 2 and len(det["feedback"]) >= 1
              and len(det["activity"]) > 0,
              {k: len(det[k]) for k in ("evidence", "analyses", "reports",
                                        "feedback", "activity")})
        check("detail report_status reflects released v2",
              det["report_status"] == "released", det["report_status"])
        check("detail analysis_status computed",
              det["analysis_status"] in ("executed", "partial", "failed"),
              det["analysis_status"])

    r = requests.get(f"{TARGET}/cases/", headers=admin, timeout=60)
    row = next((c for c in r.json() if c["id"] == case_id), None)
    check("case row carries table aggregates",
          bool(row) and row.get("evidence_count") == 2
          and row.get("report_status") == "released"
          and row.get("analysis_status") in ("executed", "partial"),
          row)

    # ------------------------------------------------------------------
    # 10. Immediate revocation cuts every path
    # ------------------------------------------------------------------
    print("\n-- 10. Revocation --")
    r = requests.delete(f"{TARGET}/cases/{case_id}/share/{inv1_id}",
                        headers=admin, timeout=60)
    check("revoke investigator1", r.status_code == 200, r.status_code)
    for path, name in ((f"/reports/{rep_id}", "report metadata"),
                       (f"/reports/{rep_id}/download", "report PDF"),
                       (f"/cases/{case_id}/detail", "case detail"),
                       (f"/cases/{case_id}/analyses", "analyses"),
                       (f"/cases/{case_id}/reports", "case reports")):
        r = requests.get(f"{TARGET}{path}", headers=inv1, timeout=60)
        check(f"revoked investigator loses {name}",
              r.status_code in (403, 404), f"{path} -> {r.status_code}")

    print(f"\n{'='*60}")
    print(f"RESULT: {PASS} passed, {FAIL} failed")
    if FAILURES:
        print("Failed checks:")
        for f in FAILURES:
            print(f"  - {f}")
    return 1 if FAIL else 0


if __name__ == "__main__":
    sys.exit(main())
