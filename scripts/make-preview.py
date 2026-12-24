"""Draw the picture that WhatsApp and other apps show beside a link to the app: app/img/preview.jpg, 1200 x 630.

python scripts/make-preview.py            needs numpy and Pillow with Raqm, which joins the Arabic letters

It is the app icon's ring (make-icons.py) on the same oxblood velvet, with the name in both languages. Everything sits
in the middle square, because some apps cut the picture to a square. It shows no price: the picture is made once.
"""
import importlib.util
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / "app" / "fonts"
sys.dont_write_bytecode = True  # no __pycache__ beside the scripts
spec = importlib.util.spec_from_file_location("icons", ROOT / "scripts" / "make-icons.py")
icons = importlib.util.module_from_spec(spec)
spec.loader.exec_module(icons)

W, H, K = 1200, 630, 2  # drawn at twice the size, then scaled down


def velvet(w, h):
    """The icon's velvet over a wide card, lit from behind the ring."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    t = icons.smoothstep(0.0, 1.0, np.hypot((x - w / 2) / (0.62 * w), (y - 0.34 * h) / (0.95 * h)))
    stops = icons.VELVET["burgundy"]
    return Image.fromarray(np.clip(icons.ramp(t, [(0.0, stops[0]), (0.5, stops[1]), (1.0, stops[2])]), 0, 255).astype(np.uint8))


def ring(size):
    """The icon's ring with its shadow and glint, cut out: the same drawing on black and on white gives its coverage."""
    drawn = []
    for shade in (0.0, 255.0):
        icons.velvet = lambda stops, shade=shade: np.full((icons.SS, icons.SS, 3), shade, np.float32)
        drawn.append(np.asarray(icons.draw_icon("burgundy", frame=False), np.float32))
    black, white = drawn
    alpha = np.clip(1 - (white - black).mean(axis=-1) / 255, 0, 1)
    colour = np.clip(black / np.maximum(alpha, 1e-3)[..., None], 0, 255)
    cut = Image.fromarray(np.dstack([colour, alpha * 255]).astype(np.uint8), "RGBA")
    return cut.crop((420, 330, 1628, 1680)).resize((round(size * 1208 / 1350), size), Image.LANCZOS)


def font(name, size, weight=None):
    f = ImageFont.truetype(str(FONTS / f"{name}.woff2"), size * K)
    if weight:
        f.set_variation_by_axes([weight])
    return f


def main():
    card = velvet(W * K, H * K)
    r = ring(262 * K)
    card.paste(r, ((W * K - r.width) // 2, 62 * K), r)
    frame = Image.new("L", card.size, 0)
    ImageDraw.Draw(frame).rounded_rectangle([26 * K, 26 * K, (W - 26) * K, (H - 26) * K], radius=30 * K, outline=255, width=3 * K)
    card.paste(icons.gold_fill(W * K, (243, 220, 154), (156, 108, 30)).crop((0, 0, W * K, H * K)), (0, 0), frame)
    d = ImageDraw.Draw(card)
    ivory, gold = (250, 243, 236), (236, 205, 143)
    middle = W * K / 2
    d.text((middle, 432 * K), "ذهب اليوم", font=font("NotoNaskhArabic-normal-600_700-arabic", 98, 700), fill=ivory, anchor="ms", direction="rtl", language="ar")
    d.text((middle, 505 * K), "Gold Today", font=font("SourceSerif4-normal-500_600-latin", 46, 600), fill=gold, anchor="ms")
    d.text((middle, 562 * K), "أسعار الذهب في عُمان", font=font("Almarai-normal-400-arabic", 29), fill=ivory, anchor="ms", direction="rtl", language="ar")
    out = ROOT / "app" / "img" / "preview.jpg"
    card.resize((W, H), Image.LANCZOS).save(out, quality=88, optimize=True, progressive=True)
    print(out, f"{out.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
