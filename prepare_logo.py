"""Prepare app logos from the blue-atom 'Evidence Fusion AI' source image.

- logo.png      : full logo (emblem + wordmark), white bg -> transparent, trimmed
- logo-mark.png : square atom emblem only (for favicon / sidebar / topbar)
"""
from pathlib import Path

from PIL import Image

SRC = Path(r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\_logo_candidates\latest_1796990428225_0.jpg")
PUB = Path(r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\frontend\public")

WHITE_THRESHOLD = 245


def white_to_transparent(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if r >= WHITE_THRESHOLD and g >= WHITE_THRESHOLD and b >= WHITE_THRESHOLD:
                px[x, y] = (r, g, b, 0)
            elif r > 235 and g > 235 and b > 235:
                fade = min(r, g, b) - WHITE_THRESHOLD
                px[x, y] = (r, g, b, max(0, 255 - fade * 25))
    return im


def trim(im: Image.Image, pad: int = 8) -> Image.Image:
    bbox = im.getbbox()
    if not bbox:
        return im
    left = max(0, bbox[0] - pad)
    top = max(0, bbox[1] - pad)
    right = min(im.size[0], bbox[2] + pad)
    bottom = min(im.size[1], bbox[3] + pad)
    return im.crop((left, top, right, bottom))


def content_rows(im: Image.Image) -> list:
    """Rows (y) that contain any non-white pixel."""
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    rows = []
    for y in range(h):
        for x in range(0, w, 3):
            r, g, b = px[x, y]
            if r < WHITE_THRESHOLD or g < WHITE_THRESHOLD or b < WHITE_THRESHOLD:
                rows.append(y)
                break
    return rows


def main() -> None:
    src = Image.open(SRC).convert("RGB")
    print(f"source: {src.size}")

    # --- find gap between atom emblem and wordmark ---
    rows = content_rows(src)
    if not rows:
        raise SystemExit("no content found")
    first = rows[0]
    rowset = set(rows)
    # walk down from first content row; first long empty run = gap before text
    y = first
    gap_start = None
    run = 0
    while y < src.size[1]:
        if y in rowset:
            run = 0
        else:
            run += 1
            if run >= 15:  # 15 consecutive empty rows = real gap
                gap_start = y - run + 1
                break
        y += 1
    if gap_start is None:
        gap_start = src.size[1]
    print(f"content rows {first}..{rows[-1]}, emblem gap at {gap_start}")

    # --- full logo ---
    full = white_to_transparent(src)
    full = trim(full)
    if full.size[0] > 1200:
        ratio = 1200 / full.size[0]
        full = full.resize((1200, int(full.size[1] * ratio)), Image.LANCZOS)
    out_full = PUB / "logo.png"
    full.save(out_full, "PNG", optimize=True)
    print(f"logo.png: {full.size} -> {out_full} ({out_full.stat().st_size} bytes)")

    # --- square emblem: only the atom (above the gap) ---
    emblem_src = white_to_transparent(src.crop((0, 0, src.size[0], gap_start)))
    emblem = trim(emblem_src, pad=4)
    side = max(emblem.size)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(emblem, ((side - emblem.size[0]) // 2, (side - emblem.size[1]) // 2), emblem)
    canvas = canvas.resize((512, 512), Image.LANCZOS)
    out_mark = PUB / "logo-mark.png"
    canvas.save(out_mark, "PNG", optimize=True)
    print(f"logo-mark.png: {canvas.size} -> {out_mark} ({out_mark.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
