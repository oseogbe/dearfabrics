import { describe, expect, it } from "vitest";
import {
  YardageError,
  assertYardage,
  isStockValidForRule,
  isYardageAllowed,
  lineDiscount,
  lineTotal,
  lineTotalBeforeDiscount,
  unitPriceFieldLabel,
  unitPriceSuffix,
  validateRule,
  yardageOptionLabel,
  formatNaira,
} from "@domain/index.ts";
import { perPieceRule, perYardRule } from "../fixtures";

describe("yardage rules", () => {
  it("per-yard fabrics accept every whole yard from 3 to 6", () => {
    for (const y of [3, 4, 5, 6]) expect(isYardageAllowed(perYardRule, y)).toBe(true);
  });

  it("rejects 7 yards (and 2, 2.5, 0) of a per-yard fabric such as lace", () => {
    for (const y of [7, 2, 2.5, 0, -3]) expect(isYardageAllowed(perYardRule, y)).toBe(false);
    expect(() => assertYardage(perYardRule, 7)).toThrow(YardageError);
  });

  it("per-piece (Ankara) accepts 6 and 12 only", () => {
    expect(isYardageAllowed(perPieceRule, 6)).toBe(true);
    expect(isYardageAllowed(perPieceRule, 12)).toBe(true);
  });

  it("rejects 3 yards of Ankara, and non-multiples of the piece", () => {
    for (const y of [3, 4, 5, 9, 18]) expect(isYardageAllowed(perPieceRule, y)).toBe(false);
    expect(() => assertYardage(perPieceRule, 3)).toThrow(/Choose 6, 12 yards/);
  });

  it("validates rules the same way as the DB check constraint", () => {
    expect(validateRule(perYardRule)).toBeNull();
    expect(validateRule(perPieceRule)).toBeNull();
    expect(validateRule({ allowedYardages: [6, 9], pricingUnitYards: 6 })).toMatch(/multiple/);
    expect(validateRule({ allowedYardages: [], pricingUnitYards: 1 })).toMatch(/at least one/);
    expect(validateRule({ allowedYardages: [3], pricingUnitYards: 0 })).toMatch(/whole number/);
    expect(validateRule({ allowedYardages: [3, 3], pricingUnitYards: 1 })).toMatch(/unique/);
  });

  it("labels options and prices for each rule type", () => {
    expect(yardageOptionLabel(perYardRule, 4)).toBe("4 yds");
    expect(yardageOptionLabel(perPieceRule, 6)).toBe("6 yds (1 piece)");
    expect(yardageOptionLabel(perPieceRule, 12)).toBe("12 yds (2 pieces)");
    expect(unitPriceSuffix(perYardRule)).toBe("/ yard");
    expect(unitPriceSuffix(perPieceRule)).toBe("/ 6 yds");
    expect(unitPriceFieldLabel(perYardRule)).toBe("Price per yard");
    expect(unitPriceFieldLabel(perPieceRule)).toBe("Price per 6-yard piece");
  });

  it("Ankara stock must be a multiple of 6", () => {
    expect(isStockValidForRule(perPieceRule, 72)).toBe(true);
    expect(isStockValidForRule(perPieceRule, 70)).toBe(false);
    expect(isStockValidForRule(perYardRule, 7)).toBe(true);
  });
});

describe("pricing maths (kobo)", () => {
  it("Lace at ₦8,000/yard × 4 yds × 1 = ₦32,000", () => {
    const total = lineTotal({ unitPrice: 800_000, yards: 4, pricingUnitYards: 1, quantity: 1 });
    expect(total).toBe(3_200_000);
    expect(formatNaira(total)).toBe("₦32,000");
  });

  it("Ankara at ₦18,000/piece, 12 yds × 1 = ₦36,000", () => {
    expect(lineTotal({ unitPrice: 1_800_000, yards: 12, pricingUnitYards: 6, quantity: 1 })).toBe(3_600_000);
  });

  it("multiplies by quantity", () => {
    expect(lineTotal({ unitPrice: 800_000, yards: 3, pricingUnitYards: 1, quantity: 3 })).toBe(7_200_000);
    expect(lineTotal({ unitPrice: 1_800_000, yards: 6, pricingUnitYards: 6, quantity: 2 })).toBe(3_600_000);
  });

  it("applies the campaign discount per pricing unit and never goes below zero", () => {
    const input = { unitPrice: 1_000_000, discountPerUnit: 150_000, yards: 5, pricingUnitYards: 1, quantity: 2 };
    expect(lineTotal(input)).toBe(8_500_000);
    expect(lineTotalBeforeDiscount(input)).toBe(10_000_000);
    expect(lineDiscount(input)).toBe(1_500_000);
    expect(lineTotal({ ...input, discountPerUnit: 5_000_000 })).toBe(0);
  });

  it("refuses lengths that aren't whole pricing units, and bad quantities", () => {
    expect(() => lineTotal({ unitPrice: 1, yards: 9, pricingUnitYards: 6, quantity: 1 })).toThrow(YardageError);
    expect(() => lineTotal({ unitPrice: 1, yards: 3, pricingUnitYards: 1, quantity: 0 })).toThrow(RangeError);
  });

  it("formats naira with en-NG grouping", () => {
    expect(formatNaira(2_500_000)).toBe("₦25,000");
    expect(formatNaira(0)).toBe("₦0");
  });
});
