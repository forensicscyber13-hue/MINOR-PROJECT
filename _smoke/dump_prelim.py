"""Full text of preliminary paragraphs + style details + libs check."""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
import docx

PATH = r"C:\Users\ABHISHEK\Downloads\DFSMinor_Project_Report_Template_FINAL_CLEAN_2026_27.docx"
d = docx.Document(PATH)

for i in list(range(0, 30)) + [41, 42]:
    if i < len(d.paragraphs):
        p = d.paragraphs[i]
        print(f"--- [{i}] style={p.style.name} align={p.alignment}")
        print(repr(p.text))

print("\n=== STYLE FONTS ===")
for name in ("Normal", "Heading 1", "Heading 2", "List Bullet"):
    st = d.styles[name]
    f = st.font
    print(f"{name}: font={f.name} size={f.size} bold={f.bold} color={f.color.rgb if f.color and f.color.type else None}")
    try:
        pf = st.paragraph_format
        print(f"   spacing line={pf.line_spacing} before={pf.space_before} after={pf.space_after} align={pf.alignment}")
    except Exception as e:
        print("   ", e)

print("\n=== TABLE 0 full rows ===")
for r in d.tables[0].rows:
    print([c.text for c in r.cells])

print("\n=== libs ===")
import importlib
for m in ("matplotlib", "PIL"):
    try:
        importlib.import_module(m)
        print(m, "OK")
    except Exception as e:
        print(m, "MISSING", e)
