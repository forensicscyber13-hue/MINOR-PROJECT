"""Dump the report template structure: paragraphs, styles, tables, sections."""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
import docx
from docx.shared import Pt

PATH = r"C:\Users\ABHISHEK\Downloads\DFSMinor_Project_Report_Template_FINAL_CLEAN_2026_27.docx"
d = docx.Document(PATH)

print("=== SECTIONS ===")
for i, s in enumerate(d.sections):
    print(f"  [{i}] page={s.page_width}x{s.page_height} margins L{s.left_margin} R{s.right_margin} T{s.top_margin} B{s.bottom_margin}")
    for kind, part in (("HEADER", s.header), ("FOOTER", s.footer)):
        for p in part.paragraphs:
            if p.text.strip():
                print(f"      {kind}: {p.text!r}")

print("\n=== BODY (idx | style | text) ===")
for i, p in enumerate(d.paragraphs):
    t = p.text.replace("\t", " <TAB> ").strip()
    if not t and p.style.name in ("Normal",):
        continue
    runs = [r for r in p.runs if r.text.strip()]
    bold = any(r.bold for r in runs)
    sizes = {r.font.size.pt for r in runs if r.font.size}
    print(f"{i:4d} | {p.style.name:<28} | b={int(bold)} sz={sizes or '-'} | {t[:160]}")

print("\n=== TABLES ===")
for ti, tbl in enumerate(d.tables):
    print(f"  table {ti}: {len(tbl.rows)}x{len(tbl.columns)} style={tbl.style.name if tbl.style else None}")
    for ri, row in enumerate(tbl.rows[:6]):
        cells = [c.text.strip()[:40] for c in row.cells]
        print(f"     r{ri}: {cells}")
    if len(tbl.rows) > 6:
        print(f"     ... {len(tbl.rows)-6} more rows")
