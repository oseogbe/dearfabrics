"""Side-by-side review sheet of generated images: python scripts/contact_sheet.py out.jpg a.png b.png ..."""
import sys
from PIL import Image, ImageDraw
out, files = sys.argv[1], sys.argv[2:]
H = 360
thumbs = []
for f in files:
    im = Image.open(f).convert("RGB"); im.thumbnail((10_000, H))
    thumbs.append((f.split("/")[-1].split("\\")[-1], im))
cols = 4
rows = [thumbs[i:i + cols] for i in range(0, len(thumbs), cols)]
W = max(sum(t.width for _, t in r) + 10 * (len(r) + 1) for r in rows)
sheet = Image.new("RGB", (W, len(rows) * (H + 30) + 10), "white")
y = 10
for r in rows:
    x = 10
    for name, t in r:
        sheet.paste(t, (x, y)); ImageDraw.Draw(sheet).text((x, y + H + 4), f"{name} {Image.open([f for f in files if f.endswith(name)][0]).size}", fill="black"); x += t.width + 10
    y += H + 30
sheet.save(out, quality=85)
