"""Print dimensions + hashes of all logo candidates to identify each precisely."""
import hashlib
from pathlib import Path

from PIL import Image

files = [
    Path(r"C:\Users\ABHISHEK\Downloads\Evidence Fusion AI Forensic Logo.png"),
    Path(r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\_logo_candidates\1796788186191_user_2eda69271c.jpg"),
    Path(r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\frontend\public\logo.png"),
    Path(r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\frontend\public\logo-mark.png"),
]
cand = Path(r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\_logo_candidates")
files += sorted(cand.glob("*"))

for f in files:
    if not f.exists():
        print(f"MISSING {f}")
        continue
    data = f.read_bytes()
    h = hashlib.sha1(data).hexdigest()[:12]
    try:
        im = Image.open(f)
        dims = f"{im.size[0]}x{im.size[1]} {im.mode}"
        # aspect ratio + average colour of a few sample points to distinguish
        px = im.convert("RGB")
        w, h2 = px.size
        samples = [px.getpixel((x, y)) for x, y in
                   [(w // 2, h2 // 4), (w // 2, h2 // 2), (w // 4, h2 // 2), (3 * w // 4, h2 // 2)]]
    except Exception as exc:
        dims = f"ERR {exc}"
        samples = []
    print(f"{f.name:55} {len(data):>8}B sha1={h} {dims} samples={samples}")
