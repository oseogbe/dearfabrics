// Campaign rules (pure). The AUTHORITATIVE resolution is the Postgres view
// `product_effective_prices`; this mirror implements the same rules for the admin
// live preview and for unit tests. Keep both in sync:
//   - only campaigns that are active AND starts_at <= now < ends_at are live
//   - no stacking: highest priority wins; tie → biggest discount; tie → lowest id
//   - percent: round(unit × pct / 100); fixed: amount off per pricing unit
//   - the price never drops below ₦0

export type DiscountType = "percent" | "fixed";
export type CampaignScope = "all" | "categories" | "products";
export type CampaignStatus = "scheduled" | "live" | "ended" | "disabled";

export interface CampaignRule {
  id: string;
  priority: number;
  discountType: DiscountType;
  discountValue: number;
  isActive: boolean;
  startsAt: string | Date;
  endsAt: string | Date;
  scope: CampaignScope;
  categoryIds?: string[];
  productIds?: string[];
  excludedProductIds?: string[];
}

export interface PricedProduct {
  id: string;
  categoryId: string;
  unitPrice: number;
}

export interface ResolvedPrice<C extends CampaignRule = CampaignRule> {
  campaign: C | null;
  discountPerUnit: number;
  effectiveUnitPrice: number;
}

const t = (d: string | Date) => (d instanceof Date ? d.getTime() : new Date(d).getTime());

export function campaignStatus(
  c: Pick<CampaignRule, "isActive" | "startsAt" | "endsAt">,
  now: Date = new Date(),
): CampaignStatus {
  if (!c.isActive) return "disabled";
  const n = now.getTime();
  if (n < t(c.startsAt)) return "scheduled";
  if (n >= t(c.endsAt)) return "ended";
  return "live";
}

export function discountPerUnit(unitPrice: number, type: DiscountType, value: number): number {
  const raw =
    type === "percent" ? Math.round((unitPrice * Math.min(Math.max(value, 0), 100)) / 100) : Math.max(0, value);
  return Math.min(unitPrice, raw);
}

export function campaignAppliesTo(c: CampaignRule, p: Pick<PricedProduct, "id" | "categoryId">): boolean {
  if (c.excludedProductIds?.includes(p.id)) return false;
  switch (c.scope) {
    case "all":
      return true;
    case "categories":
      return (c.categoryIds ?? []).includes(p.categoryId);
    case "products":
      return (c.productIds ?? []).includes(p.id);
  }
}

export function resolveCampaign<C extends CampaignRule>(
  product: PricedProduct,
  campaigns: C[],
  now: Date = new Date(),
): ResolvedPrice<C> {
  let best: { c: C; d: number } | null = null;
  for (const c of campaigns) {
    if (campaignStatus(c, now) !== "live" || !campaignAppliesTo(c, product)) continue;
    const d = discountPerUnit(product.unitPrice, c.discountType, c.discountValue);
    if (
      !best ||
      c.priority > best.c.priority ||
      (c.priority === best.c.priority && (d > best.d || (d === best.d && c.id < best.c.id)))
    ) {
      best = { c, d };
    }
  }
  return {
    campaign: best?.c ?? null,
    discountPerUnit: best?.d ?? 0,
    effectiveUnitPrice: product.unitPrice - (best?.d ?? 0),
  };
}

/** Time left, clamped at 0, for countdowns. */
export function timeRemaining(endsAt: string | Date, now: Date = new Date()) {
  const ms = Math.max(0, t(endsAt) - now.getTime());
  const s = Math.floor(ms / 1000);
  return {
    ms,
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
  };
}
