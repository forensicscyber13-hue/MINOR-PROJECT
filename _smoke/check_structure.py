import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
import docx

d = docx.Document(r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\Minor_Project_Report_Chitra_Aggarwal.docx")
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

pb = [p for p in d.paragraphs if p._p.find(f".//{W}pageBreakBefore") is not None]
brk = [p for p in d.paragraphs if p._p.findall(f'.//{W}br[@{W}type="page"]')]
print("page_break_before paras:", len(pb))
for p in pb:
    print("   pb:", p.text.strip()[:55])
print("inline break paras (should be 0):", len(brk))

for p in d.paragraphs:
    t = p.text.strip()
    if "\n" not in p.text:
        continue
    if t.startswith("Figure 1:"):
        print("LOF align:", p.alignment)
    elif t.startswith("Table 1:"):
        print("LOT align:", p.alignment)
    elif t.startswith("CHAPTER 1:"):
        print("TOC align:", p.alignment)

# alignment census of normal body paragraphs
from collections import Counter
c = Counter()
for p in d.paragraphs:
    if p.style.name == "Normal" and p.text.strip():
        c[str(p.alignment)] += 1
print("Normal para alignments:", dict(c))
