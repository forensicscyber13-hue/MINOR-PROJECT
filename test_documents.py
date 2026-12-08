"""Verify extraction + parsing + category for all 10 documents (offline)."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DOCS = HERE / "Forensic_Case_Studies"
sys.path.insert(0, str(HERE / "backend"))

from app.utils import doc_text  # noqa: E402

EXPECTED = {
    "FC-2026-001": "Murder Investigation",
    "FC-2026-002": "Cybercrime and Digital Evidence",
    "FC-2026-003": "Mobile Phone Forensic Investigation",
    "FC-2026-004": "Financial Fraud Investigation",
    "FC-2026-005": "Fingerprint Identification",
    "FC-2026-006": "Bloodstain Pattern Analysis",
    "FC-2026-007": "Document Forgery",
    "FC-2026-008": "Drug and Chemical Analysis",
    "FC-2026-009": "Sexual Assault Evidence Examination",
    "FC-2026-010": "Road Accident and Forensic Reconstruction",
}

REQUIRED = [
    "Case ID", "Case Title", "Case Background", "Incident Description",
    "Crime Scene Details", "Evidence Collected", "Forensic Examination Required",
    "Investigation Procedure", "Tools and Techniques Used", "Forensic Findings",
    "Evidence Analysis", "Conclusion", "Case Status",
]

files = sorted(p for p in DOCS.glob("*.docx") if p.name != "Master_Index.docx")
ok = 0
for p in files:
    res = doc_text.analyse(p)
    cs = res["case_study"]
    problems = []
    if not cs:
        problems.append("not parsed")
    else:
        missing = [h for h in REQUIRED if h not in cs["section_headings"]]
        if missing:
            problems.append(f"missing {missing}")
        exp = EXPECTED.get(cs["case_id"])
        if cs["category"] != exp:
            problems.append(f"category={cs['category']!r} expected={exp!r}")
        for f in ("case_id", "title", "conclusion", "status"):
            if not cs.get(f):
                problems.append(f"empty {f}")
        if not cs["evidence_items"]:
            problems.append("no evidence items")
        if not cs["findings"]:
            problems.append("no findings")
        if not res["graph"] or res["graph"]["counts"]["nodes"] < 5:
            problems.append("graph too small")
    status = "PASS" if not problems else "FAIL"
    if status == "PASS":
        ok += 1
    cid = cs["case_id"] if cs else "?"
    cat = cs["category"] if cs else "-"
    print(f"[{status}] {cid}  {cat}")
    for pr in problems:
        print(f"        !! {pr}")

print(f"\n{ok}/{len(files)} passed")
sys.exit(0 if ok == len(files) else 1)
