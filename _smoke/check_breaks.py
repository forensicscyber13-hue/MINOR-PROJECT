"""Check page breaks + heading style spacing in template vs generated."""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
import docx
from docx.text.paragraph import Paragraph

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

GEN = r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\Minor_Project_Report_Chitra_Aggarwal.docx"
TPL = r"C:\Users\ABHISHEK\Downloads\DFSMinor_Project_Report_Template_FINAL_CLEAN_2026_27.docx"

def breaks(path, label):
    d = docx.Document(path)
    print(f"\n=== {label}: explicit page breaks ===")
    n = 0
    for i, p in enumerate(d.paragraphs):
        brs = p._p.findall(f".//{W}br[@{W}type='page']")
        if brs:
            n += len(brs)
            print(f"  [{i}] {p.text[:60]!r} (style={p.style.name})")
    # pageBreakBefore in styles
    print(f"  total inline page breaks: {n}")
    for name in ("Heading 1", "Heading 2", "Normal"):
        st = d.styles[name]
        pbb = st.element.find(f".//{W}pageBreakBefore")
        print(f"  style '{name}' pageBreakBefore: {'YES' if pbb is not None else 'no'}")
        pf = st.paragraph_format
        print(f"    space_before={pf.space_before} space_after={pf.space_after} line={pf.line_spacing}")

breaks(TPL, "TEMPLATE")
breaks(GEN, "GENERATED")

# where do empties sit (generated): context before/after
d = docx.Document(GEN)
print("\n=== generated: empty paragraph contexts (first 40) ===")
paras = d.paragraphs
cnt = 0
for i, p in enumerate(paras):
    if not p.text.strip() and not p._p.findall(f".//{W}drawing"):
        prev = paras[i-1].text.strip()[:40] if i else "<start>"
        nxt = paras[i+1].text.strip()[:40] if i+1 < len(paras) else "<end>"
        has_break = bool(p._p.findall(f".//{W}br[@{W}type='page']"))
        cnt += 1
        if cnt <= 40 or has_break:
            print(f"  [{i}]{' BREAK' if has_break else ''} after={prev!r} before={nxt!r}")
print(f"  ... total empties: {cnt}")
