import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { computeOrderTotals, isYardageAllowed, lineTotal, lineTotalBeforeDiscount } from "@domain/index.ts";
import * as catalog from "./api/catalog";
import { listLiveCampaigns } from "./api/campaigns";
import { lineKey, type CartLine } from "@/store/cart";
import type { StorefrontProduct } from "./types";

export const qk = {
  settings: ["settings"] as const,
  categories: ["categories"] as const,
  locations: ["locations", "active"] as const,
  campaigns: ["campaigns", "live"] as const,
  colours: ["colours"] as const,
  homeSlides: ["home-slides"] as const,
  siteImages: ["site-images"] as const,
  products: (f: catalog.ProductFilters) => ["products", f] as const,
  product: (slug: string) => ["product", slug] as const,
  stock: (ids: string[]) => ["stock", ids] as const,
  cart: (ids: string[]) => ["cart-products", ids] as const,
};

export const useSettings = () => useQuery({ queryKey: qk.settings, queryFn: catalog.getSettings, staleTime: 5 * 60_000 });
export const useCategories = () => useQuery({ queryKey: qk.categories, queryFn: catalog.listCategories, staleTime: 5 * 60_000 });
export const useActiveLocations = () => useQuery({ queryKey: qk.locations, queryFn: catalog.listActiveLocations, staleTime: 5 * 60_000 });
export const useLiveCampaigns = () => useQuery({ queryKey: qk.campaigns, queryFn: listLiveCampaigns, staleTime: 60_000 });
export const useHomeSlides = () => useQuery({ queryKey: qk.homeSlides, queryFn: catalog.listHomeSlides, staleTime: 5 * 60_000 });
export const useSiteImages = () => useQuery({ queryKey: qk.siteImages, queryFn: catalog.getSiteImages, staleTime: 5 * 60_000 });
export const useColours = () => useQuery({ queryKey: qk.colours, queryFn: catalog.listColours, staleTime: 10 * 60_000 });
export const useProducts = (f: catalog.ProductFilters) =>
  useQuery({ queryKey: qk.products(f), queryFn: () => catalog.listProducts(f), placeholderData: (prev) => prev });
export const useProduct = (slug: string) => useQuery({ queryKey: qk.product(slug), queryFn: () => catalog.getProduct(slug) });
export const useAvailableStock = (ids: string[]) =>
  useQuery({ queryKey: qk.stock(ids), queryFn: () => catalog.getAvailableStock(ids), enabled: ids.length > 0, staleTime: 15_000 });

export interface PricedCartLine extends CartLine {
  key: string;
  lineTotal: number;
  lineTotalBefore: number;
  issue: string | null;
  product: StorefrontProduct | null;
}

/**
 * Re-prices the cart from the server (current campaign prices, availability, yardage rules)
 * and groups it into shipments with the same pure functions create-order uses.
 * DISPLAY ONLY: create-order recomputes everything server-side.
 */
export function useCartPricing(lines: CartLine[]) {
  const ids = useMemo(() => [...new Set(lines.map((l) => l.productId))].sort(), [lines]);
  const productsQ = useQuery({ queryKey: qk.cart(ids), queryFn: () => catalog.getCartProducts(ids), enabled: ids.length > 0, staleTime: 30_000 });
  const stockQ = useAvailableStock(ids);
  const settingsQ = useSettings();

  return useMemo(() => {
    const byId = new Map((productsQ.data ?? []).map((p) => [p.id, p]));
    const priced: PricedCartLine[] = lines.map((l) => {
      const p = productsQ.data ? byId.get(l.productId) ?? null : null;
      const unitPrice = p?.unit_price ?? l.unitPrice;
      const discountPerUnit = p?.discount_per_unit ?? l.discountPerUnit;
      const pricingUnitYards = p?.pricing_unit_yards ?? l.pricingUnitYards;
      let issue: string | null = null;
      if (productsQ.data && !p) issue = "No longer available";
      else if (p && !isYardageAllowed({ allowedYardages: p.allowed_yardages, pricingUnitYards: p.pricing_unit_yards }, l.yards)) {
        issue = `${l.yards} yds is no longer offered`;
      }
      const usedYards = lines.filter((o) => o.productId === l.productId).reduce((s, o) => s + o.yards * o.quantity, 0);
      const available = stockQ.data?.[l.productId];
      if (!issue && available != null && usedYards > available) issue = `Only ${available} yards left`;
      const safe = l.yards % pricingUnitYards === 0;
      return {
        ...l,
        key: lineKey(l),
        unitPrice,
        discountPerUnit,
        pricingUnitYards,
        campaignName: p ? p.campaign_name : l.campaignName,
        locationId: p?.location_id ?? l.locationId,
        locationName: p?.location_name ?? l.locationName,
        locationSortOrder: p?.location_sort_order ?? l.locationSortOrder,
        lineTotal: safe ? lineTotal({ unitPrice, discountPerUnit, yards: l.yards, pricingUnitYards, quantity: l.quantity }) : 0,
        lineTotalBefore: safe ? lineTotalBeforeDiscount({ unitPrice, yards: l.yards, pricingUnitYards, quantity: l.quantity }) : 0,
        issue,
        product: p,
      };
    });
    const valid = priced.filter((l) => !l.issue);
    const totals = computeOrderTotals(
      valid.map((l) => ({ ...l, lineTotal: l.lineTotal })),
      null,
      { baseDeliveryFee: settingsQ.data?.base_delivery_fee ?? 500000, taxRateBps: settingsQ.data?.tax_rate_bps ?? 750 },
    );
    return {
      lines: priced,
      totals,
      hasIssues: priced.some((l) => l.issue),
      isLoading: productsQ.isLoading || settingsQ.isLoading,
      baseDeliveryFee: settingsQ.data?.base_delivery_fee ?? 500000,
      estimateTexts: {
        sameCity: settingsQ.data?.delivery_estimate_same_city ?? "1–2 days",
        otherCity: settingsQ.data?.delivery_estimate_other_city ?? "3–8 days",
      },
      discountTotal: valid.reduce((s, l) => s + (l.lineTotalBefore - l.lineTotal), 0),
    };
  }, [lines, productsQ.data, productsQ.isLoading, stockQ.data, settingsQ.data, settingsQ.isLoading]);
}
