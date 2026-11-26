import { beforeEach, describe, expect, it } from "vitest";
import { cartCount, lineKey, safeStorage, useCart } from "@/store/cart";

const base = {
  productId: "p1",
  slug: "s",
  name: "Test Lace",
  categoryName: "Lace",
  imageUrl: null,
  yards: 4,
  quantity: 1,
  unitPrice: 800_000,
  pricingUnitYards: 1,
  discountPerUnit: 0,
  campaignName: null,
  locationId: "loc-a",
  locationName: "Fixture A",
  locationSortOrder: 1,
};

describe("cart store", () => {
  beforeEach(() => useCart.setState({ lines: [], announcement: "" }));

  it("merges the same product + length and announces changes for screen readers", () => {
    useCart.getState().add(base);
    useCart.getState().add({ ...base, quantity: 2 });
    expect(useCart.getState().lines).toHaveLength(1);
    expect(useCart.getState().lines[0].quantity).toBe(3);
    expect(useCart.getState().announcement).toMatch(/Added 2 × 4 yards of Test Lace/);
  });

  it("keeps different lengths as separate lines", () => {
    useCart.getState().add(base);
    useCart.getState().add({ ...base, yards: 6 });
    expect(useCart.getState().lines).toHaveLength(2);
    expect(cartCount(useCart.getState().lines)).toBe(2);
  });

  it("clamps quantity and removes lines", () => {
    useCart.getState().add(base);
    const key = lineKey(base);
    useCart.getState().setQuantity(key, 0);
    expect(useCart.getState().lines[0].quantity).toBe(1);
    useCart.getState().remove(key);
    expect(useCart.getState().lines).toHaveLength(0);
  });

  it("storage never throws when localStorage is unavailable", () => {
    const original = window.localStorage;
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("denied");
      },
    });
    expect(() => safeStorage.setItem("k", "v")).not.toThrow();
    expect(safeStorage.getItem("k")).toBe("v");
    Object.defineProperty(window, "localStorage", { configurable: true, value: original });
  });
});
