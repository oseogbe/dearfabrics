// Yardage rules are DATA on each category (allowed_yardages + pricing_unit_yards),
// never hard-coded per category name. Seed values:
//   every fabric category → allowed [3,4,5,6], unit 1 (priced per yard)
//   Ankara               → allowed [6,12],    unit 6 (priced per 6-yard piece)

export interface YardageRule {
  allowedYardages: number[];
  pricingUnitYards: number;
}

export class YardageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "YardageError";
  }
}

/** Returns an error message if the rule itself is invalid (mirrors the DB CHECK constraint). */
export function validateRule(rule: YardageRule): string | null {
  const { allowedYardages, pricingUnitYards } = rule;
  if (!Number.isInteger(pricingUnitYards) || pricingUnitYards < 1) {
    return "Pricing unit must be a whole number of yards (1 or more).";
  }
  if (allowedYardages.length === 0) return "Add at least one allowed yardage.";
  for (const y of allowedYardages) {
    if (!Number.isInteger(y) || y < 1) return `${y} is not a whole number of yards.`;
    if (y % pricingUnitYards !== 0) {
      return `${y} yds is not a multiple of the ${pricingUnitYards}-yard pricing unit.`;
    }
  }
  if (new Set(allowedYardages).size !== allowedYardages.length) return "Allowed yardages must be unique.";
  return null;
}

export function sortedYardages(rule: YardageRule): number[] {
  return [...rule.allowedYardages].sort((a, b) => a - b);
}

export function isYardageAllowed(rule: YardageRule, yards: number): boolean {
  return (
    Number.isInteger(yards) &&
    yards > 0 &&
    yards % rule.pricingUnitYards === 0 &&
    rule.allowedYardages.includes(yards)
  );
}

export function assertYardage(rule: YardageRule, yards: number): void {
  if (!isYardageAllowed(rule, yards)) {
    throw new YardageError(
      `${yards} yards is not available. Choose ${sortedYardages(rule).join(", ")} yards.`,
    );
  }
}

/** Number of pricing units in a length: 4 yds of a per-yard fabric → 4; 12 yds of Ankara → 2. */
export function pricingUnitsFor(rule: Pick<YardageRule, "pricingUnitYards">, yards: number): number {
  return yards / rule.pricingUnitYards;
}

export function isPerPiece(rule: Pick<YardageRule, "pricingUnitYards">): boolean {
  return rule.pricingUnitYards > 1;
}

/** Segmented-button label: "4 yds" or "12 yds (2 pieces)". */
export function yardageOptionLabel(rule: Pick<YardageRule, "pricingUnitYards">, yards: number): string {
  if (!isPerPiece(rule)) return `${yards} yds`;
  const pieces = pricingUnitsFor(rule, yards);
  return `${yards} yds (${pieces} ${pieces === 1 ? "piece" : "pieces"})`;
}

/** Price suffix on cards: "/ yard" or "/ 6 yds". */
export function unitPriceSuffix(rule: Pick<YardageRule, "pricingUnitYards">): string {
  return isPerPiece(rule) ? `/ ${rule.pricingUnitYards} yds` : "/ yard";
}

/** Admin form label: "Price per yard" or "Price per 6-yard piece". */
export function unitPriceFieldLabel(rule: Pick<YardageRule, "pricingUnitYards">): string {
  return isPerPiece(rule) ? `Price per ${rule.pricingUnitYards}-yard piece` : "Price per yard";
}

/** Stock (in yards) must be sellable in whole pricing units, e.g. Ankara stock is a multiple of 6. */
export function isStockValidForRule(rule: Pick<YardageRule, "pricingUnitYards">, stockYards: number): boolean {
  return Number.isInteger(stockYards) && stockYards >= 0 && stockYards % rule.pricingUnitYards === 0;
}
