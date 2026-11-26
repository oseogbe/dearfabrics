// Line price maths. The DB view `product_effective_prices` decides WHICH discount applies;
// these functions do the arithmetic, identically in the browser and in create-order.

import { YardageError } from "./yardage.ts";

export interface LinePriceInput {
  /** Price per pricing unit, in kobo (per yard, or per 6-yard piece for Ankara). */
  unitPrice: number;
  /** Campaign discount per pricing unit, in kobo. */
  discountPerUnit?: number;
  yards: number;
  pricingUnitYards: number;
  quantity: number;
}

export function effectiveUnitPrice(unitPrice: number, discountPerUnit = 0): number {
  return Math.max(0, unitPrice - Math.max(0, discountPerUnit));
}

function units(yards: number, pricingUnitYards: number): number {
  if (!Number.isInteger(yards) || yards <= 0 || yards % pricingUnitYards !== 0) {
    throw new YardageError(`${yards} yards is not a whole number of ${pricingUnitYards}-yard units.`);
  }
  return yards / pricingUnitYards;
}

function assertQuantity(quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 1) throw new RangeError("Quantity must be a whole number of 1 or more.");
}

/** unit_price × (yards ÷ pricing_unit_yards) × quantity, after any campaign discount. */
export function lineTotal(input: LinePriceInput): number {
  assertQuantity(input.quantity);
  return effectiveUnitPrice(input.unitPrice, input.discountPerUnit) * units(input.yards, input.pricingUnitYards) * input.quantity;
}

/** Same line before any discount (for strikethrough prices). */
export function lineTotalBeforeDiscount(input: LinePriceInput): number {
  assertQuantity(input.quantity);
  return input.unitPrice * units(input.yards, input.pricingUnitYards) * input.quantity;
}

export function lineDiscount(input: LinePriceInput): number {
  return lineTotalBeforeDiscount(input) - lineTotal(input);
}
