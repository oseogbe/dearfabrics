// Value-added tax. Nigerian VAT is 7.5%; the rate lives in settings.tax_rate_bps
// (basis points: 750 = 7.5%) and is snapshotted on every order.
// Charged on goods only (not delivery), rounded to the nearest kobo. Mirrored in create_order_tx.

export function calculateTax(taxableKobo: number, rateBps: number): number {
  if (rateBps <= 0 || taxableKobo <= 0) return 0;
  return Math.round((taxableKobo * rateBps) / 10_000);
}

/** 750 → "7.5%" */
export function formatTaxRate(rateBps: number): string {
  return `${Number((rateBps / 100).toFixed(2))}%`;
}
