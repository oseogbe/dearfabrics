// Image helpers: srcset building (display) and in-browser standardisation (admin uploads).

import type { ImageRef } from "./types";

/** Standard widths. Product card 400/800; gallery up to 1600. */
export const PRODUCT_WIDTHS = [400, 800, 1600] as const;

export function srcSetFor(img: Pick<ImageRef, "url" | "variants"> | null | undefined): string | undefined {
  if (!img?.variants) return undefined;
  const entries = Object.entries(img.variants)
    .map(([w, url]) => [Number(w), url] as const)
    .filter(([w]) => Number.isFinite(w))
    .sort((a, b) => a[0] - b[0]);
  return entries.length ? entries.map(([w, url]) => `${url} ${w}w`).join(", ") : undefined;
}

export function bestSrc(img: Pick<ImageRef, "url" | "variants"> | null | undefined, preferred = 800): string | undefined {
  if (!img) return undefined;
  return img.variants?.[String(preferred)] ?? img.url;
}

// ── Admin upload pipeline (runs in the browser) ─────────────────────────────
// 1. auto-orient (createImageBitmap honours EXIF orientation)
// 2. crop to the locked 4:5 area chosen in the crop UI
// 3. resize to 400 / 800 / 1600 px wide and encode WebP
export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface EncodedVariant {
  width: number;
  height: number;
  blob: Blob;
}

async function loadOriented(file: Blob): Promise<ImageBitmap> {
  return createImageBitmap(file, { imageOrientation: "from-image" });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Image encoding failed"))), type, quality),
  );
}

/** Encode under a byte budget by stepping quality down. */
async function encodeWebp(canvas: HTMLCanvasElement, maxBytes: number): Promise<Blob> {
  let quality = 0.86;
  let blob = await canvasToBlob(canvas, "image/webp", quality);
  while (blob.size > maxBytes && quality > 0.5) {
    quality -= 0.08;
    blob = await canvasToBlob(canvas, "image/webp", quality);
  }
  return blob;
}

export async function standardiseImage(
  file: Blob,
  crop: CropArea | null,
  widths: readonly number[] = PRODUCT_WIDTHS,
  aspect = 4 / 5,
): Promise<EncodedVariant[]> {
  const bmp = await loadOriented(file);
  const area: CropArea =
    crop ??
    (() => {
      // centre-crop to aspect
      const srcAspect = bmp.width / bmp.height;
      if (srcAspect > aspect) {
        const w = bmp.height * aspect;
        return { x: (bmp.width - w) / 2, y: 0, width: w, height: bmp.height };
      }
      const h = bmp.width / aspect;
      return { x: 0, y: (bmp.height - h) / 2, width: bmp.width, height: h };
    })();

  const out: EncodedVariant[] = [];
  for (const w of widths) {
    const width = Math.min(w, Math.round(area.width)) || w;
    const height = Math.round(width / aspect);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, area.x, area.y, area.width, area.height, 0, 0, width, height);
    const budget = w <= 400 ? 80_000 : w <= 800 ? 250_000 : 600_000;
    out.push({ width: w, height, blob: await encodeWebp(canvas, budget) });
  }
  bmp.close();
  return out;
}

/** Soft colour placeholder per product, derived from its first colour tag. */
const SWATCH: Record<string, string> = {
  ivory: "#F4EFE4",
  white: "#F5F3EF",
  cream: "#F1E9D8",
  champagne: "#EADBC0",
  gold: "#E7C98A",
  burgundy: "#C9A3A6",
  red: "#D9A9A3",
  green: "#BFD0C2",
  emerald: "#B5CDBE",
  amber: "#F6D9A0",
  indigo: "#B9C0D6",
  blue: "#BCC8DD",
  terracotta: "#E3BCA6",
  orange: "#EFCBA8",
  pink: "#F1D2D3",
  blush: "#F3D9D6",
  saffron: "#F7DA9C",
  yellow: "#F4E2A8",
  navy: "#B6BCCB",
  black: "#CFCBC6",
  sage: "#CFD8C9",
  oat: "#E9DFCF",
  beige: "#E8DDCB",
  ochre: "#E9CF9C",
  olive: "#D0D0B4",
  charcoal: "#C8C6C3",
  grey: "#D6D3CF",
  royal: "#BCC6E0",
  sand: "#E6D8C0",
};

export function swatchFor(colours: string[] | null | undefined): string {
  for (const c of colours ?? []) if (SWATCH[c]) return SWATCH[c];
  return "#F3EDE3";
}

/** React 18 doesn't know `fetchPriority`; emit the lowercase HTML attribute instead. */
export function fetchPriority(high: boolean | undefined): Record<string, string> {
  return high ? { fetchpriority: "high" } : {};
}
