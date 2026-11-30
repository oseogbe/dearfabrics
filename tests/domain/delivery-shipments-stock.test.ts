import { describe, expect, it } from "vitest";
import {
  availableAfterCart,
  calculateShipmentFee,
  canFulfil,
  computeOrderTotals,
  fulfilmentSummary,
  groupIntoShipments,
  isLowStock,
  maxQuantityFor,
  stockState,
} from "@domain/index.ts";
import { makeLocation } from "../fixtures";

const settings = { baseDeliveryFee: 500_000, taxRateBps: 0 }; // ₦5,000, VAT tested separately
const address = { state: "Fixture State", city: "Fixture LGA", street: "1 Test Road" };
const A = makeLocation();
const B = makeLocation();
const line = (loc: typeof A, total: number, id = "x") => ({ id, locationId: loc.id, locationName: loc.name, locationSortOrder: loc.sort_order, lineTotal: total });

describe("delivery fee", () => {
  it("is the flat base fee per shipment (single choke point for future distance pricing)", () => {
    expect(calculateShipmentFee({ locationId: A.id, itemsSubtotal: 1 }, address, settings)).toBe(500_000);
    expect(calculateShipmentFee({ locationId: A.id, itemsSubtotal: 1 }, null, { baseDeliveryFee: 750_000 })).toBe(750_000);
  });
});

describe("shipments", () => {
  it("one location → one shipment, ₦5,000 delivery", () => {
    const t = computeOrderTotals([line(A, 3_200_000, "l1"), line(A, 1_000_000, "l2")], address, settings);
    expect(t.shipments).toHaveLength(1);
    expect(t.deliveryTotal).toBe(500_000);
    expect(t.itemsSubtotal).toBe(4_200_000);
    expect(t.grandTotal).toBe(4_700_000);
  });

  it("two locations → two shipments, ₦10,000 delivery", () => {
    const t = computeOrderTotals([line(A, 3_200_000), line(B, 1_800_000)], address, settings);
    expect(t.shipments).toHaveLength(2);
    expect(t.shipments.map((s) => s.deliveryFee)).toEqual([500_000, 500_000]);
    expect(t.deliveryTotal).toBe(1_000_000);
    expect(t.grandTotal).toBe(6_000_000);
  });

  it("groups deterministically by location sort order, so client and server number shipments the same", () => {
    const groups = groupIntoShipments([line(B, 1), line(A, 2), line(B, 3)]);
    expect(groups.map((g) => g.locationId)).toEqual([A.id, B.id]);
    expect(groups[1].items).toHaveLength(2);
    expect(groups[1].itemsSubtotal).toBe(4);
  });

  it("handles any number of locations", () => {
    const locs = Array.from({ length: 7 }, () => makeLocation());
    const t = computeOrderTotals(locs.map((l) => line(l, 100)), address, settings);
    expect(t.shipments).toHaveLength(7);
    expect(t.deliveryTotal).toBe(3_500_000);
  });
});

describe("stock", () => {
  it("checks yards × quantity against available stock", () => {
    expect(canFulfil(12, 6, 2)).toBe(true);
    expect(canFulfil(11, 6, 2)).toBe(false);
    expect(maxQuantityFor(20, 6)).toBe(3);
    expect(maxQuantityFor(5, 6)).toBe(0);
  });

  it("disables a yardage option when stock can't cover it", () => {
    // 5 yards left: 3/4/5 ok, 6 not
    expect([3, 4, 5, 6].filter((y) => canFulfil(5, y))).toEqual([3, 4, 5]);
  });

  it("accounts for other cart lines of the same product", () => {
    const cart = [
      { productId: "p", yards: 6, quantity: 1 },
      { productId: "p", yards: 3, quantity: 2 },
      { productId: "q", yards: 6, quantity: 5 },
    ];
    expect(availableAfterCart(20, cart, "p")).toBe(8);
    expect(availableAfterCart(20, cart, "p", 3)).toBe(14);
  });

  it("low stock and sold-out states", () => {
    expect(isLowStock(8, 10)).toBe(true);
    expect(isLowStock(0, 10)).toBe(false);
    expect(stockState(2, 10, 3)).toBe("out");
    expect(stockState(5, 10, 3)).toBe("low");
    expect(stockState(50, 10, 3)).toBe("in_stock");
  });
});

describe("fulfilment summary", () => {
  it("derives the order-level label from shipments", () => {
    expect(fulfilmentSummary(["processing", "processing"])).toBe("Processing");
    expect(fulfilmentSummary(["shipped", "processing"])).toBe("Partially shipped");
    expect(fulfilmentSummary(["shipped", "shipped"])).toBe("Shipped");
    expect(fulfilmentSummary(["delivered", "processing"])).toBe("Partially delivered");
    expect(fulfilmentSummary(["delivered", "shipped"])).toBe("Partially delivered");
    expect(fulfilmentSummary(["delivered", "delivered"])).toBe("Fulfilled");
    expect(fulfilmentSummary(["delivered", "cancelled"])).toBe("Fulfilled");
    expect(fulfilmentSummary(["cancelled"])).toBe("Cancelled");
    expect(fulfilmentSummary(["processing"], "pending_payment")).toBe("Awaiting payment");
  });
});
