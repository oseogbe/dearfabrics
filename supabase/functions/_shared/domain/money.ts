// Money is ALWAYS stored and computed as integer kobo (1 NGN = 100 kobo).
// Only format at the edge (UI, emails, CSV).

export const KOBO_PER_NAIRA = 100;

const nairaFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** 2500000 → "₦25,000" */
export function formatNaira(kobo: number): string {
  return nairaFormatter.format(kobo / KOBO_PER_NAIRA);
}

export function nairaToKobo(naira: number): number {
  return Math.round(naira * KOBO_PER_NAIRA);
}

export function koboToNaira(kobo: number): number {
  return kobo / KOBO_PER_NAIRA;
}

export function isKobo(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}
