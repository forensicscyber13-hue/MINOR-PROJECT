"""Generate the three report figures with PIL (no matplotlib available)."""
import os
from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(__file__), "figs")
os.makedirs(OUT, exist_ok=True)
ARIAL = "C:\\Windows\\Fonts\\arial.ttf"
ARIALB = "C:\\Windows\\Fonts\\arialbd.ttf"

NAVY = (31, 78, 121)
BLUE = (68, 114, 196)
LIGHT = (221, 235, 247)
GREY = (89, 89, 89)
WHITE = (255, 255, 255)
GREEN = (112, 173, 71)


def f(size, bold=False):
    return ImageFont.truetype(ARIALB if bold else ARIAL, size)


def box(d, xy, text, fill=LIGHT, outline=NAVY, bold=True, fs=26, radius=14):
    d.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=3)
    font = f(fs, bold)
    lines = text.split("\n")
    widths = [d.textlength(ln, font=font) for ln in lines]
    cx = (xy[0] + xy[2]) / 2
    cy = (xy[1] + xy[3]) / 2
    lh = fs + 8
    y = cy - (len(lines) * lh) / 2 + 4
    for ln, w in zip(lines, widths):
        d.text((cx - w / 2, y), ln, font=font, fill=(20, 20, 20))
        y += lh


def arrow(d, x1, y1, x2, y2, color=NAVY, w=4):
    d.line((x1, y1, x2, y2), fill=color, width=w)
    import math
    ang = math.atan2(y2 - y1, x2 - x1)
    L = 14
    for s in (0.42, -0.42):
        d.line((x2, y2, x2 - L * math.cos(ang + s), y2 - L * math.sin(ang + s)),
               fill=color, width=w)


# ---------------- Figure 1: multidisciplinary conceptual framework ----------------
def fig1():
    im = Image.new("RGB", (1500, 760), WHITE)
    d = ImageDraw.Draw(im)
    d.text((40, 24), "Digital Forensics", font=f(30, True), fill=NAVY)
    box(d, (60, 80, 480, 250),
        "DIGITAL FORENSICS\nEvidence integrity\nSHA-256 / SHA-512\nChain of custody")
    box(d, (60, 300, 480, 470),
        "CYBER SECURITY\nThreat modelling\nMITRE ATT&CK\nAccess control (RBAC)")
    box(d, (60, 520, 480, 690),
        "ARTIFICIAL INTELLIGENCE\nEntity extraction\nCorrelation summaries\nGemini (server-side)")
    box(d, (620, 240, 1000, 520),
        "EVIDENCEFUSION AI\nSingle Web Platform\n\nIngest  -  Verify  -  Correlate\nReconstruct  -  Report",
        fill=(255, 242, 204), outline=(191, 143, 0), fs=30)
    box(d, (1080, 90, 1450, 230), "Verified Findings\n(integrity proven)", fill=(226, 239, 218), outline=GREEN)
    box(d, (1080, 320, 1450, 460), "Relationship Graph\n(entities + evidence)", fill=(226, 239, 218), outline=GREEN)
    box(d, (1080, 550, 1450, 690), "Threat Timeline\n(incident replay)", fill=(226, 239, 218), outline=GREEN)
    arrow(d, 480, 165, 620, 300)
    arrow(d, 480, 385, 620, 380)
    arrow(d, 480, 605, 620, 460)
    arrow(d, 1000, 300, 1080, 170)
    arrow(d, 1000, 380, 1080, 390)
    arrow(d, 1000, 460, 1080, 610)
    im.save(os.path.join(OUT, "fig1_framework.png"))


# ---------------- Figure 2: evidence processing workflow ----------------
def fig2():
    steps = [
        "1. Evidence upload",
        "2. Working copy staged\n(original untouched)",
        "3. SHA-256 / SHA-512\ncomputed",
        "4. Metadata extraction\n(no execution)",
        "5. Text + case-study\nparsing (13 sections)",
        "6. Entity extraction\n+ correlation",
        "7. Graph, timeline\nand AI summary",
        "8. Chain-of-custody\naudit log entry",
    ]
    im = Image.new("RGB", (1500, 900), WHITE)
    d = ImageDraw.Draw(im)
    xs = [70, 560, 1050]
    positions = []
    y = 50
    for i, s in enumerate(steps):
        col = i % 3
        row = i // 3
        x = xs[col]
        yy = 60 + row * 290
        positions.append((x, yy, x + 380, yy + 170))
    # 8th step spans nicely: place at row2 col1 (index7 -> col1 row2)
    for s, p in zip(steps, positions):
        box(d, p, s, fs=25)
    # arrows: within rows left->right, and row transitions
    for i in range(len(positions) - 1):
        a, b = positions[i], positions[i + 1]
        if a[1] == b[1]:            # same row
            arrow(d, a[2] + 6, (a[1] + a[3]) // 2, b[0] - 6, (b[1] + b[3]) // 2)
        else:                        # next row: down from right edge back to left
            d.line((a[2] - 30, a[3] + 6, a[2] - 30, a[3] + 60), fill=NAVY, width=4)
            d.line((a[2] - 30, a[3] + 60, 60, a[3] + 60), fill=NAVY, width=4)
            arrow(d, 60, a[3] + 60, 60, b[1] - 6)
    im.save(os.path.join(OUT, "fig2_workflow.png"))


# ---------------- Figure 3: verification results bar chart ----------------
def fig3():
    data = [
        ("API endpoints", 17, 17),
        ("App routes", 9, 9),
        ("Interaction flows", 22, 22),
        ("Mobile checks", 5, 5),
        ("Dual-session", 5, 5),
        ("Case studies", 10, 10),
    ]
    W, H = 1400, 760
    im = Image.new("RGB", (W, H), WHITE)
    d = ImageDraw.Draw(im)
    left, top, right, bottom = 240, 90, 1340, 620
    d.rectangle((left, top, right, bottom), outline=GREY, width=2)
    maxv = 24
    # gridlines
    for g in range(0, maxv + 1, 4):
        y = bottom - (g / maxv) * (bottom - top)
        d.line((left, y, right, y), fill=(225, 225, 225), width=1)
        d.text((left - 45, y - 12), str(g), font=f(22), fill=GREY)
    bw = 150
    gap = ((right - left) - len(data) * bw) / (len(data) + 1)
    x = left + gap
    for label, passed, total in data:
        h = (passed / maxv) * (bottom - top)
        d.rectangle((x, bottom - h, x + bw, bottom), fill=BLUE, outline=NAVY, width=2)
        txt = f"{passed}/{total}"
        d.text((x + bw / 2 - d.textlength(txt, font=f(26, True)) / 2, bottom - h - 38),
               txt, font=f(26, True), fill=NAVY)
        # wrapped x label
        words = label.split()
        ly = bottom + 14
        if len(words) > 1:
            d.text((x + bw / 2 - d.textlength(words[0], font=f(22)) / 2, ly), words[0], font=f(22), fill=(30, 30, 30))
            d.text((x + bw / 2 - d.textlength(" ".join(words[1:]), font=f(22)) / 2, ly + 28),
                   " ".join(words[1:]), font=f(22), fill=(30, 30, 30))
        else:
            d.text((x + bw / 2 - d.textlength(label, font=f(22)) / 2, ly), label, font=f(22), fill=(30, 30, 30))
        x += bw + gap
    d.text((left, 30), "Automated verification results on the live deployment (16 December 2026)",
           font=f(28, True), fill=NAVY)
    im.save(os.path.join(OUT, "fig3_results.png"))


fig1()
fig2()
fig3()
for n in ("fig1_framework.png", "fig2_workflow.png", "fig3_results.png"):
    p = os.path.join(OUT, n)
    print(n, os.path.getsize(p), "bytes")
