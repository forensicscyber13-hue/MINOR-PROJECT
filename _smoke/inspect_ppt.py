"""Dump the PPT template structure: slides, layouts, placeholders, styling."""
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from pptx import Presentation
from pptx.util import Emu

PATH = r"C:\Users\ABHISHEK\Downloads\DFS_Project_PPT_Template_2026_27.pptx"
prs = Presentation(PATH)

print(f"slide size: {prs.slide_width} x {prs.slide_height} EMU "
      f"= {Emu(prs.slide_width).inches:.2f} x {Emu(prs.slide_height).inches:.2f} in")
print(f"slides: {len(prs.slides)} | masters: {len(prs.slide_masters)}")

for mi, master in enumerate(prs.slide_masters):
    print(f"\n=== MASTER {mi}: {master.name} ===")
    for li, layout in enumerate(master.slide_layouts):
        phs = [(p.placeholder_format.idx, p.placeholder_format.type, p.name)
               for p in layout.placeholders]
        print(f"  layout[{li}] {layout.name!r}: {phs}")

for i, slide in enumerate(prs.slides):
    print(f"\n=== SLIDE {i + 1} (layout: {slide.slide_layout.name}) ===")
    for sh in slide.shapes:
        kind = sh.shape_type
        txt = ""
        if sh.has_text_frame:
            txt = " | ".join(p.text for p in sh.text_frame.paragraphs if p.text)[:200]
        ph = ""
        if sh.is_placeholder:
            pf = sh.placeholder_format
            ph = f" PH idx={pf.idx} type={pf.type}"
        print(f"  [{sh.shape_id}] {sh.name!r}{ph} type={kind} "
              f"pos=({Emu(sh.left).inches:.2f},{Emu(sh.top).inches:.2f}) "
              f"size=({Emu(sh.width).inches:.2f}x{Emu(sh.height).inches:.2f})")
        if txt:
            print(f"        text: {txt}")
        if sh.has_text_frame:
            for pi, p in enumerate(sh.text_frame.paragraphs):
                if not p.text:
                    continue
                runs = []
                for r in p.runs:
                    f = r.font
                    color = None
                    try:
                        if f.color and f.color.type is not None:
                            color = str(f.color.rgb)
                    except Exception:
                        color = "?"
                    runs.append(f"{r.text[:40]!r}(sz={f.size.pt if f.size else None},"
                                f"b={f.bold},font={f.name},col={color})")
                print(f"        p{pi} lvl={p.level} align={p.alignment}: {' '.join(runs[:3])}")
