"""Verify the built PPT: no template instructions/placeholders left."""
import re
import sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from pptx import Presentation

PATH = r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\Minor_Project_PPT_Chitra_Aggarwal.pptx"
prs = Presentation(PATH)

BAD = [
    "Briefly introduce", "Clearly define the problem", "State the overall",
    "Summarize the most relevant", "Use this slide only", "Use this slide when",
    "Present the investigation", "Show major implementation",
    "Interpret what the results", "Use APA 7th edition consistently",
    "Recommended body text", "INSERT FIGURE", "Do not overcrowd",
    "Add measurable objectives", "Include only sources actually used",
    "Explain the real-world", "Use one relevant statistic",
    "Identify the existing challenge", "Keep the statement specific",
    "Do not copy text", "Explain how the three", "Evidence or dataset source",
    "Operating System / Hardware:", "Dataset and features:",
    "Threat / vulnerability", "Present the most important",
    "Compare findings with literature", "Dataset / evidence limitations",
    "Summarize the problem", "Journal: Author", "Questions & Discussion",
    "Use a clean white background", "Step 1",
]

issues = 0
for i, slide in enumerate(prs.slides, 1):
    texts = []
    for sh in slide.shapes:
        if sh.has_text_frame:
            texts.append(sh.text_frame.text)
    blob = "\n".join(texts)
    title = texts[0].split("\n")[0] if texts else "?"
    print(f"[{i:>2}] {title[:60]}")
    for bad in BAD:
        if bad in blob:
            # 'Questions & Discussion' is legit on the thank-you slide
            if bad == "Questions & Discussion" and i == 19:
                continue
            print(f"      !! LEFTOVER: {bad}")
            issues += 1
    for m in re.finditer(r"_{5,}", blob):
        line = blob[max(0, m.start() - 60):m.end() + 10].replace("\n", " ")
        if "Supervisor" not in line and "Supervisor(s)" not in line:
            print(f"      ?? underscore: ...{line}...")
            issues += 1

print(f"\nslides: {len(prs.slides)} | issues: {issues}")
sys.exit(1 if issues else 0)
