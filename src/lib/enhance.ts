// Product photo "Enhance": pure pixel maths, no DOM (unit-tested in tests/lib/enhance.test.ts).
//
// The rule (owner policy): AI may clean up or replace the BACKGROUND, correct white balance and
// exposure, and extend the backdrop to fit 4:5. It must never redraw the fabric or anything sold.
//
// How that is guaranteed:
//  1. The AI is only asked to paint everything except the item in a flat "key" colour.
//  2. We turn its answer into a mask (key colour = background) and THROW ITS PIXELS AWAY.
//  3. The final image is the ORIGINAL photo's pixels inside the mask, on a plain backdrop we draw.
//  4. If the AI moved or reshaped the item (low alignment) or the mask is implausible, the result is refused.
// White balance / exposure are global, capped multipliers on the original pixels, done here, not by AI.
// Extending to 4:5 pads the canvas with the same plain backdrop: nothing is invented.

export interface Pixels {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel (same layout as ImageData.data). */
  data: Uint8ClampedArray;
}

export type Rgb = readonly [number, number, number];

export const KEY_COLOURS = {
  green: [0, 255, 0],
  magenta: [255, 0, 255],
  blue: [0, 0, 255],
} as const satisfies Record<string, Rgb>;
export type KeyName = keyof typeof KEY_COLOURS;

/** Warm off-white backdrop: top → bottom, like a seamless paper sweep. */
export const BACKDROP_TOP: Rgb = [245, 242, 236];
export const BACKDROP_BOTTOM: Rgb = [235, 230, 222];

const dist = (r: number, g: number, b: number, k: Rgb) => Math.hypot(r - k[0], g - k[1], b - k[2]);

/** The key colour least like anything in the photo (an emerald fabric gets magenta, not green). */
export function chooseKeyColour(img: Pixels): KeyName {
  const names = Object.keys(KEY_COLOURS) as KeyName[];
  const near: Record<KeyName, number> = { green: 0, magenta: 0, blue: 0 };
  const step = Math.max(1, Math.floor((img.width * img.height) / 20_000)) * 4;
  for (let i = 0; i < img.data.length; i += step) {
    const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
    for (const n of names) if (dist(r, g, b, KEY_COLOURS[n]) < 180) near[n]++;
  }
  return names.reduce((best, n) => (near[n] < near[best] ? n : best), names[0]);
}

/**
 * Foreground alpha from the AI's key-colour image: 0 = key colour (background), 1 = item.
 * Distances between `lo` and `hi` ramp linearly, which gives soft, anti-aliased edges.
 */
export function keyMask(ai: Pixels, key: Rgb, lo = 90, hi = 170): Float32Array {
  const n = ai.width * ai.height;
  const alpha = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const i = p * 4;
    const d = dist(ai.data[i], ai.data[i + 1], ai.data[i + 2], key);
    alpha[p] = d <= lo ? 0 : d >= hi ? 1 : (d - lo) / (hi - lo);
  }
  return alpha;
}

/** Soften the mask edge with a small box blur (radius in px), so the cut-out never looks pasted. */
export function featherMask(alpha: Float32Array, width: number, height: number, radius = 1): Float32Array {
  if (radius <= 0) return alpha;
  const tmp = new Float32Array(alpha.length);
  const out = new Float32Array(alpha.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let s = 0, c = 0;
      for (let dx = -radius; dx <= radius; dx++) {
        const xx = x + dx;
        if (xx >= 0 && xx < width) { s += alpha[y * width + xx]; c++; }
      }
      tmp[y * width + x] = s / c;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let s = 0, c = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = y + dy;
        if (yy >= 0 && yy < height) { s += tmp[yy * width + x]; c++; }
      }
      out[y * width + x] = s / c;
    }
  }
  return out;
}

/** Share of the frame that is the item (0..1). */
export function coverage(alpha: Float32Array): number {
  let s = 0;
  for (let i = 0; i < alpha.length; i++) s += alpha[i];
  return alpha.length ? s / alpha.length : 0;
}

const luma = (d: Uint8ClampedArray, i: number) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];

/**
 * Did the AI keep the item where it was? Pearson correlation of brightness between the original and the
 * AI image over the item's pixels. Re-drawn or shifted items score low. Both images must be the same size.
 */
export function alignmentScore(orig: Pixels, ai: Pixels, alpha: Float32Array): number {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  const step = Math.max(1, Math.floor(alpha.length / 40_000));
  for (let p = 0; p < alpha.length; p += step) {
    if (alpha[p] < 0.95) continue;
    const a = luma(orig.data, p * 4), b = luma(ai.data, p * 4);
    n++; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b;
  }
  if (n < 50) return 0;
  const cov = sab / n - (sa / n) * (sb / n);
  const va = saa / n - (sa / n) ** 2;
  const vb = sbb / n - (sb / n) ** 2;
  if (va < 1e-6 || vb < 1e-6) return 1; // flat item (e.g. plain fabric): nothing to compare, accept
  return cov / Math.sqrt(va * vb);
}

export const MIN_ALIGNMENT = 0.6;
export const MIN_COVERAGE = 0.03;
export const MAX_COVERAGE = 0.97;

export type MaskProblem = "no_item" | "no_background" | "moved";

/** Why a mask can't be used, or null if it is fine. */
export function checkMask(orig: Pixels, ai: Pixels, alpha: Float32Array): MaskProblem | null {
  const c = coverage(alpha);
  if (c < MIN_COVERAGE) return "no_item";
  if (c > MAX_COVERAGE) return "no_background";
  if (alignmentScore(orig, ai, alpha) < MIN_ALIGNMENT) return "moved";
  return null;
}

// ── colour: white balance + exposure ─────────────────────────────────────────

export interface Correction {
  /** Per-channel multipliers (white balance), capped to ±15 %. */
  gains: Rgb;
  /** Overall brightness multiplier, capped to 0.85–1.35. */
  exposure: number;
}

export const NO_CORRECTION: Correction = { gains: [1, 1, 1], exposure: 1 };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Estimate a gentle correction. White balance comes from what should be neutral: the photo's own
 * background (where the mask says "not the item"), or failing that its brightest 5 % (a white-patch
 * estimate). The item's colours are never used to decide its own colour, so a red fabric stays red.
 */
export function estimateCorrection(img: Pixels, alpha: Float32Array | null): Correction {
  const n = img.width * img.height;
  let r = 0, g = 0, b = 0, count = 0;
  if (alpha) {
    for (let p = 0; p < n; p++) {
      if (alpha[p] > 0.05) continue;
      const i = p * 4;
      r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; count++;
    }
  }
  if (count < n * 0.02) {
    // White patch: brightest 5 % of pixels.
    const lum = new Float32Array(n);
    for (let p = 0; p < n; p++) lum[p] = luma(img.data, p * 4);
    const threshold = percentile(lum, 0.95);
    r = g = b = count = 0;
    for (let p = 0; p < n; p++) {
      if (lum[p] < threshold) continue;
      const i = p * 4;
      r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; count++;
    }
  }
  if (count === 0) return NO_CORRECTION;
  const avg = [r / count, g / count, b / count];
  const grey = (avg[0] + avg[1] + avg[2]) / 3;
  const gains = avg.map((c) => clamp(c > 0 ? grey / c : 1, 0.85, 1.15)) as unknown as Rgb;

  // Exposure: put the item's 98th-percentile brightness (after white balance) near 235.
  const lumItem: number[] = [];
  const step = Math.max(1, Math.floor(n / 40_000));
  for (let p = 0; p < n; p += step) {
    if (alpha && alpha[p] < 0.5) continue;
    const i = p * 4;
    lumItem.push(0.2126 * img.data[i] * gains[0] + 0.7152 * img.data[i + 1] * gains[1] + 0.0722 * img.data[i + 2] * gains[2]);
  }
  const hi = lumItem.length ? percentile(Float32Array.from(lumItem), 0.98) : 235;
  const exposure = clamp(hi > 1 ? 235 / hi : 1, 0.85, 1.35);
  return { gains, exposure };
}

function percentile(values: Float32Array, q: number): number {
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
}

/**
 * Apply the correction plus the owner's fine-tuning sliders.
 * warmth: -1..1 (cooler..warmer, ±6 %), brightness: -1..1 (±15 %).
 */
export function applyCorrection(img: Pixels, c: Correction, warmth = 0, brightness = 0): Pixels {
  const out = new Uint8ClampedArray(img.data.length);
  const e = c.exposure * (1 + 0.15 * clamp(brightness, -1, 1));
  const w = 0.06 * clamp(warmth, -1, 1);
  const k = [c.gains[0] * e * (1 + w), c.gains[1] * e, c.gains[2] * e * (1 - w)];
  for (let i = 0; i < img.data.length; i += 4) {
    out[i] = img.data[i] * k[0];
    out[i + 1] = img.data[i + 1] * k[1];
    out[i + 2] = img.data[i + 2] * k[2];
    out[i + 3] = img.data[i + 3];
  }
  return { width: img.width, height: img.height, data: out };
}

// ── composite + framing ─────────────────────────────────────────────────────

export interface Placement {
  /** Output canvas size. */
  width: number;
  height: number;
  /** Where the photo goes on it. */
  x: number;
  y: number;
}

/**
 * The smallest 4:5 canvas that holds the whole photo with a small margin. The extra area is filled with
 * the plain backdrop, so the photo is extended to the frame instead of being cropped.
 */
export function fitToAspect(width: number, height: number, aspect = 4 / 5, margin = 0.04): Placement {
  const w = width * (1 + 2 * margin);
  const h = height * (1 + 2 * margin);
  const cw = Math.round(w / h > aspect ? w : h * aspect);
  const ch = Math.round(cw / aspect);
  return { width: cw, height: ch, x: Math.round((cw - width) / 2), y: Math.round((ch - height) / 2) };
}

/** Backdrop colour at row y of a canvas `height` tall. */
export function backdropAt(y: number, height: number): Rgb {
  const t = height > 1 ? y / (height - 1) : 0;
  return [0, 1, 2].map((c) => BACKDROP_TOP[c] + (BACKDROP_BOTTOM[c] - BACKDROP_TOP[c]) * t) as unknown as Rgb;
}

/**
 * Final image: the (colour-corrected) ORIGINAL pixels where alpha says "item", the plain backdrop
 * everywhere else, placed on a canvas of `place` size (use fitToAspect to extend to 4:5).
 */
export function composite(orig: Pixels, alpha: Float32Array, place: Placement = { width: orig.width, height: orig.height, x: 0, y: 0 }): Pixels {
  const out = new Uint8ClampedArray(place.width * place.height * 4);
  for (let y = 0; y < place.height; y++) {
    const bg = backdropAt(y, place.height);
    for (let x = 0; x < place.width; x++) {
      const o = (y * place.width + x) * 4;
      const sx = x - place.x, sy = y - place.y;
      let a = 0, r = 0, g = 0, b = 0;
      if (sx >= 0 && sy >= 0 && sx < orig.width && sy < orig.height) {
        const p = sy * orig.width + sx;
        a = alpha[p];
        r = orig.data[p * 4]; g = orig.data[p * 4 + 1]; b = orig.data[p * 4 + 2];
      }
      out[o] = r * a + bg[0] * (1 - a);
      out[o + 1] = g * a + bg[1] * (1 - a);
      out[o + 2] = b * a + bg[2] * (1 - a);
      out[o + 3] = 255;
    }
  }
  return { width: place.width, height: place.height, data: out };
}

// ── model input framing ─────────────────────────────────────────────────────

/** Output aspect ratios the edit model accepts (alibaba/qwen-image-3/edit). */
export const MODEL_ASPECTS = ["1:1", "2:3", "3:2", "3:4", "4:3", "7:9", "9:7", "9:16", "16:9", "21:9"] as const;
export type ModelAspect = (typeof MODEL_ASPECTS)[number];

const ratioOf = (a: string) => {
  const [w, h] = a.split(":").map(Number);
  return w / h;
};

/**
 * The model returns one of a few fixed shapes. To keep its answer pixel-aligned with our photo, we pad
 * the photo (with the key colour) to the nearest accepted shape that is at least as wide/tall, so no
 * part of the photo is cropped or stretched. Returns the padded size and the photo's offset in it.
 */
export function padForModel(width: number, height: number): { aspect: ModelAspect; width: number; height: number; x: number; y: number } {
  const r = width / height;
  let best: ModelAspect = "1:1";
  let bestScore = Infinity;
  for (const a of MODEL_ASPECTS) {
    const ar = ratioOf(a);
    // Padding needed to reach this shape, relative to the photo area.
    const pw = ar > r ? height * ar : width;
    const ph = ar > r ? height : width / ar;
    const extra = (pw * ph) / (width * height) - 1;
    if (extra < bestScore - 1e-9) { bestScore = extra; best = a; }
  }
  const ar = ratioOf(best);
  const pw = Math.round(ar > r ? height * ar : width);
  const ph = Math.round(ar > r ? height : width / ar);
  return { aspect: best, width: pw, height: ph, x: Math.round((pw - width) / 2), y: Math.round((ph - height) / 2) };
}
