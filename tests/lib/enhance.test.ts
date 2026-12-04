import { describe, expect, it } from "vitest";
import {
  alignmentScore,
  applyCorrection,
  backdropAt,
  checkMask,
  chooseKeyColour,
  composite,
  estimateCorrection,
  fitToAspect,
  keyMask,
  KEY_COLOURS,
  padForModel,
  type Pixels,
  type Rgb,
} from "@/lib/enhance";

/** w×h image; `fill(x, y)` returns the pixel colour. */
function img(w: number, h: number, fill: (x: number, y: number) => Rgb): Pixels {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fill(x, y);
      const i = (y * w + x) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  return { width: w, height: h, data };
}
const px = (p: Pixels, x: number, y: number) => Array.from(p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 3));
const inItem = (x: number, y: number) => x >= 20 && x < 60 && y >= 25 && y < 75; // the "fabric" rectangle
// A patterned "fabric": stripes, so alignment has texture to compare.
const fabric = (x: number, y: number): Rgb => ((x + y) % 8 < 4 ? [180, 30, 40] : [120, 20, 30]);
const W = 80, H = 100;

describe("enhance: key colour", () => {
  it("avoids a key colour that appears in the fabric", () => {
    expect(chooseKeyColour(img(40, 40, () => [10, 200, 60]))).not.toBe("green"); // emerald fabric
    expect(chooseKeyColour(img(40, 40, () => [220, 30, 200]))).not.toBe("magenta"); // fuchsia fabric
  });

  it("turns the key colour into background and everything else into the item", () => {
    const key = KEY_COLOURS.green;
    const ai = img(W, H, (x, y) => (inItem(x, y) ? [180, 30, 40] : key));
    const a = keyMask(ai, key);
    expect(a[(50 * W) + 40]).toBe(1);
    expect(a[0]).toBe(0);
  });
});

describe("enhance: the fabric is never redrawn", () => {
  const orig = img(W, H, (x, y) => (inItem(x, y) ? fabric(x, y) : [90, 100, 120])); // fabric on a grey-blue room
  // The AI returns the right shape but has ALSO recoloured the fabric (exactly what we must never publish).
  const ai = img(W, H, (x, y) => (inItem(x, y) ? ((x + y) % 8 < 4 ? [60, 160, 200] : [40, 120, 160]) : KEY_COLOURS.magenta));
  const alpha = keyMask(ai, KEY_COLOURS.magenta);

  it("keeps the ORIGINAL pixels inside the item, whatever the AI drew there", () => {
    const out = composite(orig, alpha);
    for (const [x, y] of [[25, 30], [40, 50], [59, 74]]) expect(px(out, x, y)).toEqual(px(orig, x, y));
  });

  it("puts the plain backdrop everywhere else", () => {
    const out = composite(orig, alpha);
    expect(px(out, 2, 2)).toEqual(backdropAt(2, H).map(Math.round));
    expect(px(out, 70, 90)).toEqual(backdropAt(90, H).map(Math.round));
  });
});

describe("enhance: safety checks", () => {
  const orig = img(W, H, (x, y) => (inItem(x, y) ? fabric(x, y) : [200, 200, 200]));

  it("accepts a mask that lines up with the photo", () => {
    const ai = img(W, H, (x, y) => (inItem(x, y) ? fabric(x, y) : KEY_COLOURS.green));
    const a = keyMask(ai, KEY_COLOURS.green);
    expect(alignmentScore(orig, ai, a)).toBeGreaterThan(0.9);
    expect(checkMask(orig, ai, a)).toBeNull();
  });

  it("refuses a result where the AI moved the fabric", () => {
    const shifted = (x: number, y: number) => fabric(x + 2, y); // pattern shifted by 2 px
    const ai = img(W, H, (x, y) => (inItem(x, y) ? shifted(x, y) : KEY_COLOURS.green));
    expect(checkMask(orig, ai, keyMask(ai, KEY_COLOURS.green))).toBe("moved");
  });

  it("refuses an all-background or all-item answer", () => {
    const allKey = img(W, H, () => KEY_COLOURS.green);
    expect(checkMask(orig, allKey, keyMask(allKey, KEY_COLOURS.green))).toBe("no_item");
    const noKey = img(W, H, (x, y) => fabric(x, y));
    expect(checkMask(orig, noKey, keyMask(noKey, KEY_COLOURS.green))).toBe("no_background");
  });
});

describe("enhance: white balance & exposure", () => {
  it("neutralises a colour cast measured on the background, without draining a red fabric", () => {
    // Warm (orange) room light: background should be grey but reads orange; the fabric is red.
    const orig = img(W, H, (x, y) => (inItem(x, y) ? [170, 40, 40] : [200, 170, 140]));
    const ai = img(W, H, (x, y) => (inItem(x, y) ? [170, 40, 40] : KEY_COLOURS.green));
    const alpha = keyMask(ai, KEY_COLOURS.green);
    const c = estimateCorrection(orig, alpha);
    expect(c.gains[0]).toBeLessThan(1); // less red
    expect(c.gains[2]).toBeGreaterThan(1); // more blue
    const out = applyCorrection(orig, c);
    const [r, g, b] = px(out, 40, 50);
    expect(r).toBeGreaterThan(g * 2); // still clearly red
    expect(r).toBeGreaterThan(b * 2);
  });

  it("caps the correction at ±15 % per channel", () => {
    const blue = img(20, 20, () => [40, 60, 250]);
    const c = estimateCorrection(blue, null);
    for (const g of c.gains) {
      expect(g).toBeGreaterThanOrEqual(0.85);
      expect(g).toBeLessThanOrEqual(1.15);
    }
    expect(c.exposure).toBeGreaterThanOrEqual(0.85);
    expect(c.exposure).toBeLessThanOrEqual(1.35);
  });
});

describe("enhance: framing", () => {
  it("extends a wide photo to 4:5 without cropping it", () => {
    const p = fitToAspect(1600, 900);
    expect(p.width / p.height).toBeCloseTo(0.8, 2);
    expect(p.width).toBeGreaterThanOrEqual(1600);
    expect(p.height).toBeGreaterThanOrEqual(900);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y + 900).toBeLessThanOrEqual(p.height);
  });

  it("pads to the nearest shape the model accepts, never cropping the photo", () => {
    for (const [w, h] of [[1600, 2000], [2000, 1500], [1000, 1000], [3000, 1000]]) {
      const pad = padForModel(w, h);
      expect(pad.width).toBeGreaterThanOrEqual(w);
      expect(pad.height).toBeGreaterThanOrEqual(h);
      const [aw, ah] = pad.aspect.split(":").map(Number);
      expect(pad.width / pad.height).toBeCloseTo(aw / ah, 2);
    }
    expect(padForModel(1600, 2000).aspect).toBe("7:9"); // closest to 4:5
  });
});
