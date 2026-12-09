"""Prepare app logos from the pastel 'Evidence Fusion AI' source image.

- logo.png      : full logo, white background made transparent, trimmed
- logo-mark.png : square emblem (folder + fingerprint + magnifier) for favicon/topbar
"""
from pathlib import Path

from PIL import Image, ImageChops

SRC = Path(r"C:\Users\ABHISHEK\Downloads\Evidence Fusion AI Forensic Logo.png")
PUB = Path(r"C:\Users\ABHISHEK\Desktop\MINOR_PROJECT\frontend\public")

WHITE_THRESHOLD = 245  # pixels >= this in all channels become transparent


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
                # soft edge: partial alpha for near-white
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


def main() -> None:
    src = Image.open(SRC).convert("RGB")
    print(f"source: {src.size}")

    # --- full logo ---
    full = white_to_transparent(src)
    full = trim(full)
    # cap width at 1200 for reasonable file size
    if full.size[0] > 1200:
        ratio = 1200 / full.size[0]
        full = full.resize((1200, int(full.size[1] * ratio)), Image.LANCZOS)
    out_full = PUB / "logo.png"
    full.save(out_full, "PNG", optimize=True)
    print(f"logo.png: {full.size} -> {out_full} ({out_full.stat().st_size} bytes)")

    # --- square emblem: crop the top graphic (folder + fingerprint + magnifier) ---
    # in the 1536x1024 source the graphic sits roughly x 290..1240, y 100..590
    w0, h0 = src.size
    gx1, gy1 = int(w0 * 0.185), int(h0 * 0.08)
    gx2, gy2 = int(w0 * 0.81), int(h0 * 0.58)
    graphic = src.crop((gx1, gy1, gx2, gy2))
    graphic = white_to_transparent(graphic)
    graphic = trim(graphic, pad=4)

    # square canvas with equal padding
    side = max(graphic.size)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(graphic, ((side - graphic.size[0]) // 2, (side - graphic.size[1]) // 2), graphic)
    canvas = canvas.resize((512, 512), Image.LANCZOS)
    out_mark = PUB / "logo-mark.png"
    canvas.save(out_mark, "PNG", optimize=True)
    print(f"logo-mark.png: {canvas.size} -> {out_mark} ({out_mark.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
