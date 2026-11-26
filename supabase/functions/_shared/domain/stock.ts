// Inventory is tracked in YARDS per product.

export function yardsRequired(yards: number, quantity: number): number {
  return yards * quantity;
}

/** How many of a given length can still be bought. */
export function maxQuantityFor(availableYards: number, yards: number): number {
  if (yards <= 0) return 0;
  return Math.max(0, Math.floor(availableYards / yards));
}

export function canFulfil(availableYards: number, yards: number, quantity = 1): boolean {
  return yardsRequired(yards, quantity) <= availableYards;
}

/** Yards still free for this product after other cart lines (optionally ignoring the line of a given length). */
export function availableAfterCart(
  stockYards: number,
  cartLines: { productId: string; yards: number; quantity: number }[],
  productId: string,
  ignoreYards?: number,
): number {
  const used = cartLines
    .filter((l) => l.productId === productId && l.yards !== ignoreYards)
    .reduce((s, l) => s + l.yards * l.quantity, 0);
  return Math.max(0, stockYards - used);
}

export function isLowStock(stockYards: number, threshold: number): boolean {
  return stockYards > 0 && stockYards <= threshold;
}

export type StockState = "in_stock" | "low" | "out";

export function stockState(stockYards: number, threshold: number, smallestYardage: number): StockState {
  if (stockYards < smallestYardage) return "out";
  return isLowStock(stockYards, threshold) ? "low" : "in_stock";
}
