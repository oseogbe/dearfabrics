"""Write NEUTRAL placeholder images at every path the seed + storefront reference,
in the standard formats (so each component's image shape is visible before real
imagery exists). Existing files are left alone unless --force is given.

Usage: python scripts/make_placeholders.py [--force]
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "public"
FORCE = "--force" in sys.argv

SWATCH = {
    "ivory": "#F4EFE4", "champagne": "#EADBC0", "burgundy": "#8E3B46", "emerald": "#2F6B52", "green": "#2F6B52",
    "amber": "#FFAE0D", "indigo": "#334A7A", "terracotta": "#B8633E", "pink": "#E8B8B9", "blush": "#EBC3BF",
    "saffron": "#F2B53A", "navy": "#24304D", "sage": "#A7B79E", "oat": "#DCCDB4", "ochre": "#C99A3D",
    "olive": "#7B7A4A", "white": "#F2F0EB", "charcoal": "#45464A", "blue": "#2D4E9A", "sand": "#D8C3A0", "cream": "#EFE4CF",
}


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def placeholder(size, color, label=None):
    w, h = size
    base = Image.new("RGB", (w, h), hex_rgb(color))
    d = ImageDraw.Draw(base)
    # soft diagonal "weave" so it reads as fabric, not a flat block
    step = max(6, w // 90)
    r, g, b = hex_rgb(color)
    shade = (max(r - 14, 0), max(g - 14, 0), max(b - 14, 0))
    for x in range(-h, w, step * 2):
        d.line([(x, 0), (x + h, h)], fill=shade, width=max(1, step // 2))
    base = base.filter(ImageFilter.GaussianBlur(radius=max(1, step // 3)))
    if label:
        d = ImageDraw.Draw(base)
        d.text((w * 0.05, h * 0.92), label, fill=(255, 255, 255) if sum(hex_rgb(color)) < 360 else (10, 10, 10))
    return base


def save(path: Path, img: Image.Image, quality=72):
    if path.exists() and not FORCE:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "WEBP", quality=quality, method=6)
    print("wrote", path.relative_to(ROOT))


seed = (ROOT / "supabase" / "seed.sql").read_text(encoding="utf-8")
products = re.findall(r"\('([^']+)',\s+'([a-z0-9-]+)',\s+'([a-z-]+)',\s+'(?:abuja|lagos|kano)',\s+\d+,\s+\d+,\s+\w+,\s+'\{([a-z,]+)\}'", seed)
for name, slug, cat, colours in products:
    color = SWATCH.get(colours.split(",")[0], "#E9E0D2")
    for n in (1, 2):
        big = placeholder((1600, 2000), color, "PLACEHOLDER")
        for w in (400, 800, 1600):
            save(PUB / "images" / "products" / f"{slug}-{n}-{w}.webp", big.resize((w, int(w * 1.25)), Image.LANCZOS))

for slug in ["lace", "ankara", "chiffon", "linen", "mens-fabrics"]:
    save(PUB / "images" / "categories" / f"{slug}-tile.webp", placeholder((800, 800), "#E9E0D2"))
    save(PUB / "images" / "categories" / f"{slug}-banner.webp", placeholder((1920, 1080), "#E9E0D2"))

for slug in ["harmattan-lace-week", "december-ankara-drop"]:
    save(PUB / "images" / "campaigns" / f"{slug}-16x9.webp", placeholder((1920, 1080), "#3A2A12"))
    save(PUB / "images" / "campaigns" / f"{slug}-4x5.webp", placeholder((1080, 1350), "#3A2A12"))

hero16 = placeholder((1920, 1080), "#C9A46A")
save(PUB / "images" / "hero" / "home-hero-16x9-1920.webp", hero16)
save(PUB / "images" / "hero" / "home-hero-16x9-1280.webp", hero16.resize((1280, 720), Image.LANCZOS))
hero45 = placeholder((1200, 1500), "#C9A46A")
save(PUB / "images" / "hero" / "home-hero-4x5-1200.webp", hero45)
save(PUB / "images" / "hero" / "home-hero-4x5-800.webp", hero45.resize((800, 1000), Image.LANCZOS))
save(PUB / "images" / "about" / "brand-story-4x5-800.webp", placeholder((800, 1000), "#DCCDB4"))
save(PUB / "images" / "about" / "about-hero-4x5-800.webp", placeholder((800, 1000), "#DCCDB4"))

og = PUB / "images" / "og" / "dear-fabrics-og.jpg"
if not og.exists() or FORCE:
    og.parent.mkdir(parents=True, exist_ok=True)
    placeholder((1200, 630), "#FAF7F2").save(og, "JPEG", quality=85)
print("products found in seed:", len(products))
