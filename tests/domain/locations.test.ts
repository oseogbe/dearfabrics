import { describe, expect, it } from "vitest";
import { deactivationBlockers, hardDeleteBlockers, LOCATION_PALETTE, paletteColor, slugify } from "@domain/locations.ts";

const unused = { activeProducts: 0, unfulfilledShipments: 0, totalProducts: 0, totalOrderItems: 0, totalShipments: 0 };

describe("location guards (mirror of DB triggers)", () => {
  it("blocks deactivation while active products exist", () => {
    const r = deactivationBlockers({ isActive: true, activeLocationCount: 3, usage: { ...unused, activeProducts: 4, totalProducts: 4 } });
    expect(r.join(" ")).toMatch(/4 active product/);
  });
  it("blocks deactivation while paid shipments are unfulfilled", () => {
    expect(deactivationBlockers({ isActive: true, activeLocationCount: 3, usage: { ...unused, unfulfilledShipments: 2 } }).join(" ")).toMatch(/2 paid shipment/);
  });
  it("allows deactivating an unused location when others are active", () => {
    expect(deactivationBlockers({ isActive: true, activeLocationCount: 2, usage: unused })).toEqual([]);
  });
  it("the last active location can't be deactivated or deleted", () => {
    expect(deactivationBlockers({ isActive: true, activeLocationCount: 1, usage: unused }).join(" ")).toMatch(/last active/);
    expect(hardDeleteBlockers({ isActive: true, activeLocationCount: 1, usage: unused }).join(" ")).toMatch(/last active/);
  });
  it("hard delete is blocked once used by products or orders", () => {
    expect(hardDeleteBlockers({ isActive: false, activeLocationCount: 2, usage: { ...unused, totalProducts: 1 } })).toHaveLength(1);
    expect(hardDeleteBlockers({ isActive: false, activeLocationCount: 2, usage: { ...unused, totalOrderItems: 1 } })).toHaveLength(1);
    expect(hardDeleteBlockers({ isActive: true, activeLocationCount: 3, usage: unused })).toEqual([]);
  });
});

describe("chart colours", () => {
  it("assigns a colour by index for any number of locations, without cycling the categorical palette", () => {
    const colours = Array.from({ length: 12 }, (_, i) => paletteColor(i));
    expect(new Set(colours.slice(0, LOCATION_PALETTE.length)).size).toBe(LOCATION_PALETTE.length);
    expect(colours.slice(LOCATION_PALETTE.length).every((c) => c === colours[LOCATION_PALETTE.length])).toBe(true);
  });
});

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("Port Harcourt")).toBe("port-harcourt");
    expect(slugify("Men's fabrics")).toBe("mens-fabrics");
    expect(slugify("  Ìbàdàn  ")).toBe("ibadan");
  });
});
