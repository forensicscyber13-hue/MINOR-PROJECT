"""Inspect spacing/font of the generated report vs template."""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
import docx
from docx.shared import Pt

GEN = r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\Minor_Project_Report_Chitra_Aggarwal.docx"
TPL = r"C:\Users\ABHISHEK\Downloads\DFSMinor_Project_Report_Template_FINAL_CLEAN_2026_27.docx"

def dump(path, label):
    d = docx.Document(path)
    print(f"\n########## {label} ##########")
    st = d.styles["Normal"]
    f = st.font
    print(f"Normal style: font={f.name} size={f.size} bold={f.bold}")
    pf = st.paragraph_format
    print(f"Normal spacing: line={pf.line_spacing} before={pf.space_before} after={pf.space_after} align={pf.alignment}")
    # rPr of Normal style (east asian font etc)
    rpr = st.element.find('.//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}rPr')
    if rpr is not None:
        import lxml.etree as ET
        print("Normal rPr:", ET.tostring(rpr, pretty_print=True).decode()[:400])

    # sample: certificate paragraph + a generated content paragraph
    for i, p in enumerate(d.paragraphs):
        t = p.text.strip()
        if t.startswith("This is to certify"):
            r = p.runs[0] if p.runs else None
            print(f"\ncertificate para: style={p.style.name} align={p.alignment}")
            if r:
                print(f"  run font={r.font.name} size={r.font.size} bold={r.bold}")
            print(f"  spacing: line={p.paragraph_format.line_spacing} before={p.paragraph_format.space_before} after={p.paragraph_format.space_after}")
            break
    for i, p in enumerate(d.paragraphs):
        t = p.text.strip()
        if t.startswith("Digital evidence now appears"):
            r = p.runs[0] if p.runs else None
            print(f"\n1.1 content para (generated): style={p.style.name} align={p.alignment}")
            if r:
                print(f"  run font={r.font.name} size={r.font.size} bold={r.bold}")
            print(f"  spacing: line={p.paragraph_format.line_spacing} before={p.paragraph_format.space_before} after={p.paragraph_format.space_after}")
            break
    # empty paragraph runs / spacing stats
    empties = 0
    doubles = []
    prev_empty = False
    for p in d.paragraphs:
        is_e = not p.text.strip()
        # picture-only paragraph?
        if p._p.findall('.//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}drawing'):
            is_e = False
        if is_e:
            empties += 1
            if prev_empty:
                doubles.append(1)
        prev_empty = is_e
    print(f"\nempty paragraphs: {empties} | consecutive-empty pairs: {len(doubles)}")

    # paragraphs with explicit line spacing != style
    explicit = 0
    for p in d.paragraphs:
        if p.paragraph_format.line_spacing is not None:
            explicit += 1
    print(f"paragraphs with EXPLICIT line_spacing: {explicit}")

    # image paragraph properties
    for p in d.paragraphs:
        if p._p.findall('.//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}drawing'):
            print(f"\nimage para: align={p.alignment} line={p.paragraph_format.line_spacing} before={p.paragraph_format.space_before} after={p.paragraph_format.space_after}")
            break

dump(TPL, "TEMPLATE")
dump(GENERATED := GEN, "GENERATED")
