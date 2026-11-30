import { describe, expect, it } from "vitest";
import { calculateTax, computeOrderTotals, deliveryEstimate, estimateSummary, formatTaxRate, isSameCity } from "@domain/index.ts";
import { makeLocation } from "../fixtures";

const VAT = 750; // 7.5%

describe("VAT", () => {
  it("is 7.5% of the amount, rounded to the nearest kobo", () => {
    expect(calculateTax(6_050_000, VAT)).toBe(453_750); // ₦60,500 → ₦4,537.50
    expect(calculateTax(333, VAT)).toBe(25); // 24.975 → 25
    expect(calculateTax(0, VAT)).toBe(0);
    expect(calculateTax(1_000_000, 0)).toBe(0);
  });

  it("formats the rate", () => {
    expect(formatTaxRate(750)).toBe("7.5%");
    expect(formatTaxRate(1000)).toBe("10%");
  });

  it("taxes goods only, not delivery (two shipments)", () => {
    const A = makeLocation();
    const B = makeLocation();
    const t = computeOrderTotals(
      [
        { locationId: A.id, locationName: A.name, lineTotal: 4_250_000 },
        { locationId: B.id, locationName: B.name, lineTotal: 1_800_000 },
      ],
      null,
      { baseDeliveryFee: 500_000, taxRateBps: VAT },
    );
    expect(t.itemsSubtotal).toBe(6_050_000);
    expect(t.deliveryTotal).toBe(1_000_000);
    expect(t.taxTotal).toBe(453_750); // 7.5% of ₦60,500 goods; ₦10,000 delivery untaxed
    expect(t.grandTotal).toBe(7_503_750);
    expect(t.taxRateBps).toBe(VAT);
  });
});

describe("delivery estimates", () => {
  const texts = { sameCity: "1–2 days", otherCity: "3–8 days" };
  const origin = makeLocation({ name: "Fixture Town", state: "Fixture State" });

  it("same city when the customer's state matches the state the item ships from", () => {
    expect(isSameCity(origin, { state: "Fixture State", city: "Some LGA" })).toBe(true);
    expect(deliveryEstimate(origin, { state: "fixture state ", city: "Some LGA" }, texts)).toBe("1–2 days");
  });

  it("the typed city is ignored: a matching city name in another state is not same city", () => {
    expect(isSameCity(origin, { state: "Elsewhere", city: "Fixture Town" })).toBe(false);
  });

  it("everywhere else is 3–8 days", () => {
    expect(deliveryEstimate(origin, { state: "Other State", city: "Other City" }, texts)).toBe("3–8 days");
  });

  it("no estimate until the customer has given an address, just a summary", () => {
    expect(deliveryEstimate(origin, null, texts)).toBeNull();
    expect(deliveryEstimate(origin, { state: "", city: "Fixture Town" }, texts)).toBeNull();
    expect(estimateSummary(origin, texts)).toBe("1–2 days within Fixture Town, 3–8 days elsewhere");
  });
});
