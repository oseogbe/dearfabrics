"""Standardise generated images (assets/generated-raw/*.png) into the site's formats.

Centre-crops to the exact aspect ratio, resizes to the standard widths and encodes WebP
under the size budgets in docs/image-style.md. Run after downloading new generations:

    python scripts/process_images.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "assets" / "generated-raw"
OUT = ROOT / "public" / "images"

BUDGET = {2560: 700_000, 400: 80_000, 800: 250_000, 1080: 350_000, 1200: 400_000, 1280: 350_000, 1600: 600_000, 1920: 600_000}


def crop_to(im: Image.Image, ratio: float) -> Image.Image:
    w, h = im.size
    if w / h > ratio:
        nw = round(h * ratio)
        x = (w - nw) // 2
        return im.crop((x, 0, x + nw, h))
    nh = round(w / ratio)
    y = (h - nh) // 2
    return im.crop((0, y, w, y + nh))


def crop_at(im: Image.Image, ratio: float, cx: float) -> Image.Image:
    """Full-height crop to `ratio`, centred on `cx` (0-1 of the width), clamped to the frame."""
    w, h = im.size
    nw = min(w, round(h * ratio))
    x = min(max(round(w * cx - nw / 2), 0), w - nw)
    return im.crop((x, 0, x + nw, h))


def save_webp(im: Image.Image, path: Path, width: int, ratio: float) -> None:
    height = round(width / ratio)
    resized = im.resize((width, height), Image.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True)
    budget = BUDGET.get(width, 500_000)
    q = 82
    while True:
        resized.save(path, "WEBP", quality=q, method=6)
        if path.stat().st_size <= budget or q <= 50:
            break
        q -= 6
    print(f"{path.relative_to(ROOT)}  {width}x{height}  {path.stat().st_size // 1024} KB  q{q}")


def export(raw_name: str, ratio: float, targets: list[tuple[str, int]]) -> None:
    src = RAW / f"{raw_name}.png"
    if not src.exists():
        print(f"(skip {raw_name}: not generated)")
        return
    im = crop_to(Image.open(src).convert("RGB"), ratio)
    for rel, width in targets:
        save_webp(im, OUT / rel, width, ratio)


R169, R45, R11 = 16 / 9, 4 / 5, 1.0

export("hero-16x9", R169, [("hero/home-hero-16x9-1280.webp", 1280), ("hero/home-hero-16x9-1920.webp", 1920)])
# Home hero carousel: 21:9 banners (subject on the right half, text space on the left) plus a
# 4:3 phone crop centred on the subject. `cx` = horizontal centre of the subject, 0-1.
R219, R43 = 21 / 9, 4 / 3
HERO_SLIDES = {"lace": 0.70, "aso-ebi": 0.73, "mens": 0.70, "ankara": 0.75, "chiffon": 0.72}
for slug, cx in HERO_SLIDES.items():
    src = RAW / f"hero-slide-{slug}.png"
    if not src.exists():
        print(f"(skip hero-slide-{slug}: not generated)")
        continue
    im = Image.open(src).convert("RGB")
    wide = crop_to(im, R219)
    for w in (1280, 1920, 2560):
        save_webp(wide, OUT / "hero" / "slides" / f"{slug}-21x9-{w}.webp", w, R219)
    phone = crop_at(wide, R43, cx)
    for w in (800, 1200):
        save_webp(phone, OUT / "hero" / "slides" / f"{slug}-4x3-{w}.webp", w, R43)

export("hero-4x5", R45, [("hero/home-hero-4x5-800.webp", 800), ("hero/home-hero-4x5-1200.webp", 1200)])

for slug in ["lace", "ankara", "chiffon", "linen", "mens-fabrics"]:
    export(f"cat-{slug}-tile", R11, [(f"categories/{slug}-tile.webp", 800)])
    export(f"cat-{slug}-banner", R169, [(f"categories/{slug}-banner.webp", 1920)])

for slug in ["harmattan-lace-week", "december-ankara-drop"]:
    export(f"campaign-{slug}-16x9", R169, [(f"campaigns/{slug}-16x9.webp", 1920)])
    export(f"campaign-{slug}-4x5", R45, [(f"campaigns/{slug}-4x5.webp", 1080)])

export("about-brand-story", R45, [("about/brand-story-4x5-800.webp", 800)])

# Home "Our story" collage: square lace close-up cut from the same shot (below the tape, clear of the hands).
_story = RAW / "about-brand-story.png"
if _story.exists():
    lace = Image.open(_story).convert("RGB").crop((120, 1560, 800, 2240))
    save_webp(lace, OUT / "about" / "brand-story-lace-1x1-600.webp", 600, R11)
export("about-hero", R45, [("about/about-hero-4x5-800.webp", 800)])

for raw in sorted(RAW.glob("product-*.png")):
    name = raw.stem.removeprefix("product-")  # <slug>-<n>
    export(raw.stem, R45, [(f"products/{name}-{w}.webp", w) for w in (400, 800, 1600)])

# Open Graph share image (1200x630 JPEG) from the hero
hero = RAW / "hero-16x9.png"
if hero.exists():
    og = crop_to(Image.open(hero).convert("RGB"), 1200 / 630).resize((1200, 630), Image.LANCZOS)
    (OUT / "og").mkdir(parents=True, exist_ok=True)
    og.save(OUT / "og" / "dear-fabrics-og.jpg", "JPEG", quality=84, optimize=True)
    print("images/og/dear-fabrics-og.jpg")
