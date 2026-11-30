// Money is ALWAYS stored and computed as integer kobo (1 NGN = 100 kobo).
// Only format at the edge (UI, emails, CSV).

export const KOBO_PER_NAIRA = 100;

const whole = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 0, maximumFractionDigits: 0 });
const withKobo = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 2500000 → "₦25,000"; 528750 → "₦5,287.50" (kobo shown only when there are any). */
export function formatNaira(kobo: number): string {
  return (kobo % 100 === 0 ? whole : withKobo).format(kobo / KOBO_PER_NAIRA);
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
