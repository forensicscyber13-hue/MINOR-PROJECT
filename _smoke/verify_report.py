"""Verify the generated report: no template instructions, no placeholders,
front matter filled, figures/tables present."""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
import docx
import re

PATH = r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\Minor_Project_Report_Chitra_Aggarwal.docx"
d = docx.Document(PATH)

BAD_PATTERNS = [
    "Replace the brief guidance", "Remove all instructional notes",
    "Write approximately 150", "Write 150", "Provide 4", "Insert the automatic",
    "For an individual project, retain", "Describe the real-world",
    "State the specific problem", "State the overall aim", "List 3",
    "Include relevant research", "State what the project is expected",
    "Define systems", "Clearly state exclusions", "List assumptions",
    "Explain why the selected scope", "Introduce the body of literature",
    "Discuss relevant peer-reviewed", "Compare relevant forensic tools",
    "Identify the gap", "Summarize the key conclusions",
    "Explain evidence acquisition", "Explain threats", "Explain the AI/ML contribution",
    "Explain how Digital Forensics", "Insert a clear diagram",
    "Describe source, type, format", "Document lawful", "Describe the collection",
    "Document hashing, chain", "Describe cleaning", "Provide an evidence inventory table",
    "Document hardware", "Provide tool name", "List languages, frameworks",
    "Explain how tools and versions", "Describe the overall research",
    "Present a clear step-by-step", "Describe processing stages",
    "Describe examination, modelling", "Explain validation, repeatability",
    "Document permissions", "Document installation", "Describe implementation step-by-step",
    "Document artefact", "Document relevant security analysis",
    "Document model implementation", "Insert relevant screenshots",
    "Provide enough detail", "Explain the role and justification",
    "Describe data, labels", "Describe the selected algorithm",
    "Explain training, validation", "Report suitable metrics",
    "Interpret model results", "Discuss interpretability",
    "Describe the relevant threat", "Identify threats, vulnerabilities",
    "Discuss likelihood, impact", "Describe prevention, detection",
    "Present important security", "Confirm that testing was authorized",
    "Present objective results", "Use numerical results",
    "Present observations and forensic", "Compare tools, methods",
    "Summarize the major findings", "Show how important findings",
    "Explain what the results mean", "Relate findings to previous",
    "Discuss evidentiary", "Discuss security implications",
    "Discuss model usefulness", "Discuss confidence, repeatability",
    "Describe incomplete, synthetic", "Describe hardware, software, tool",
    "Discuss data quality", "State what could not be investigated",
    "Explain how limitations affect", "Summarize the problem, objectives",
    "State whether each objective", "Suggest realistic improvements",
    "Use APA 7th edition consistently",
    "Supporting screenshots not essential",
    "Important code, scripts, algorithms or pseudocode",
    "Observation sheets, evidence forms",
    "Supporting analytical material",
    "Provide 4–6 keywords", "Provide 4-6 keywords",
]

issues = []
for i, p in enumerate(d.paragraphs):
    t = p.text.strip()
    if not t:
        continue
    for pat in BAD_PATTERNS:
        if pat in t:
            issues.append((i, pat, t[:90]))
            break
    # leftover underscore placeholders (long runs)
    if re.search(r"_{10,}", t):
        issues.append((i, "PLACEHOLDER ____", t[:90]))

print("=== instruction/placeholder issues ===")
if issues:
    for i, pat, t in issues:
        print(f"  [{i}] {pat} :: {t}")
else:
    print("  none - clean")

# front matter sanity
print("\n=== front matter ===")
checks = {
    "cover title": any("EvidenceFusion AI: An Intelligent" in p.text for p in d.paragraphs[:12]),
    "certificate filled": any("has been completed and submitted by the student" in p.text for p in d.paragraphs),
    "declaration name": any("Name(s): Chitra Aggarwal" in p.text for p in d.paragraphs),
    "date": any("28 December 2026" in p.text for p in d.paragraphs),
    "acknowledgement": any("I would like to thank my project supervisor" in p.text for p in d.paragraphs),
    "abstract": any("Digital investigations generate large amounts" in p.text for p in d.paragraphs),
    "keywords": any(p.text.strip().startswith("digital forensics;") for p in d.paragraphs),
    "TOC": any("CHAPTER 15: CONCLUSION" in p.text for p in d.paragraphs),
}
for k, v in checks.items():
    print(f"  {'OK ' if v else 'MISS'} {k}")

# cover table
print("\n=== cover table ===")
for row in d.tables[0].rows:
    print("  ", [c.text for c in row.cells])

# chapters present
print("\n=== chapters ===")
h1 = [p.text.strip() for p in d.paragraphs if p.style.name == "Heading 1"]
for h in h1:
    print("  ", h)

# figures
print("\n=== figure captions ===")
for p in d.paragraphs:
    if p.text.strip().startswith("Figure ") and ":" in p.text:
        print("  ", p.text.strip()[:80])
print("\n=== table captions ===")
for p in d.paragraphs:
    if p.text.strip().startswith("Table ") and ":" in p.text and len(p.text) < 120:
        print("  ", p.text.strip()[:90])

imgs = [r for r in d.part.rels.values() if "image" in r.reltype]
print(f"\nembedded images: {len(imgs)}")
print(f"tables: {len(d.tables)}")
words = sum(len(p.text.split()) for p in d.paragraphs)
print(f"approx words (body paragraphs): {words}")
