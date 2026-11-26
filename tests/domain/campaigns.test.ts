import { describe, expect, it } from "vitest";
import { campaignAppliesTo, campaignStatus, discountPerUnit, resolveCampaign, timeRemaining, type CampaignRule } from "@domain/campaigns.ts";

const NOW = new Date("2026-06-15T12:00:00Z");
const live = { isActive: true, startsAt: "2026-06-10T00:00:00Z", endsAt: "2026-06-20T00:00:00Z" };
const product = { id: "p1", categoryId: "lace", unitPrice: 1_000_000 };

const c = (over: Partial<CampaignRule>): CampaignRule => ({
  id: "c",
  priority: 0,
  discountType: "percent",
  discountValue: 10,
  scope: "all",
  ...live,
  ...over,
});

describe("campaign status (computed from time, no cron)", () => {
  it("scheduled / live / ended / disabled", () => {
    expect(campaignStatus({ ...live, startsAt: "2026-07-01T00:00:00Z", endsAt: "2026-07-02T00:00:00Z" }, NOW)).toBe("scheduled");
    expect(campaignStatus(live, NOW)).toBe("live");
    expect(campaignStatus({ ...live, endsAt: "2026-06-15T12:00:00Z" }, NOW)).toBe("ended"); // end is exclusive
    expect(campaignStatus({ ...live, isActive: false }, NOW)).toBe("disabled");
  });
});

describe("discount maths", () => {
  it("percent rounds to the nearest kobo", () => {
    expect(discountPerUnit(1_250_000, "percent", 15)).toBe(187_500);
    expect(discountPerUnit(333, "percent", 10)).toBe(33);
  });
  it("fixed is per pricing unit and capped at the price (never below ₦0)", () => {
    expect(discountPerUnit(1_800_000, "fixed", 200_000)).toBe(200_000);
    expect(discountPerUnit(100_000, "fixed", 200_000)).toBe(100_000);
  });
});

describe("scope", () => {
  it("all / categories / products, with exclusions", () => {
    expect(campaignAppliesTo(c({ scope: "all" }), product)).toBe(true);
    expect(campaignAppliesTo(c({ scope: "categories", categoryIds: ["lace"] }), product)).toBe(true);
    expect(campaignAppliesTo(c({ scope: "categories", categoryIds: ["linen"] }), product)).toBe(false);
    expect(campaignAppliesTo(c({ scope: "products", productIds: ["p1"] }), product)).toBe(true);
    expect(campaignAppliesTo(c({ scope: "all", excludedProductIds: ["p1"] }), product)).toBe(false);
  });
});

describe("resolution: no stacking", () => {
  it("applies the highest priority, even if its discount is smaller", () => {
    const r = resolveCampaign(product, [c({ id: "a", priority: 1, discountValue: 50 }), c({ id: "b", priority: 5, discountValue: 10 })], NOW);
    expect(r.campaign?.id).toBe("b");
    expect(r.effectiveUnitPrice).toBe(900_000);
  });
  it("on a priority tie, the biggest discount wins", () => {
    const r = resolveCampaign(product, [c({ id: "a", discountValue: 10 }), c({ id: "b", discountType: "fixed", discountValue: 300_000 })], NOW);
    expect(r.campaign?.id).toBe("b");
    expect(r.discountPerUnit).toBe(300_000);
  });
  it("ignores scheduled, ended and disabled campaigns", () => {
    const r = resolveCampaign(
      product,
      [c({ id: "s", startsAt: "2026-07-01T00:00:00Z", endsAt: "2026-08-01T00:00:00Z" }), c({ id: "e", endsAt: "2026-06-12T00:00:00Z" }), c({ id: "d", isActive: false })],
      NOW,
    );
    expect(r.campaign).toBeNull();
    expect(r.effectiveUnitPrice).toBe(1_000_000);
  });
  it("never drops the price below zero", () => {
    expect(resolveCampaign(product, [c({ discountType: "fixed", discountValue: 9_999_999 })], NOW).effectiveUnitPrice).toBe(0);
  });
});

describe("countdown", () => {
  it("breaks remaining time into parts and clamps at zero", () => {
    expect(timeRemaining("2026-06-16T13:01:05Z", NOW)).toMatchObject({ days: 1, hours: 1, minutes: 1, seconds: 5 });
    expect(timeRemaining("2026-06-01T00:00:00Z", NOW).ms).toBe(0);
  });
});
