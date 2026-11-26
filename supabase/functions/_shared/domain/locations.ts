// Location management guards (mirror the DB triggers, which are authoritative).
// Locations are rows in the `locations` table: never hard-code a city name.

export interface LocationUsage {
  activeProducts: number;
  unfulfilledShipments: number;
  totalProducts: number;
  totalOrderItems: number;
  totalShipments: number;
}

export interface LocationGuardInput {
  isActive: boolean;
  activeLocationCount: number;
  usage: LocationUsage;
}

export function deactivationBlockers({ isActive, activeLocationCount, usage }: LocationGuardInput): string[] {
  const reasons: string[] = [];
  if (!isActive) return reasons;
  if (activeLocationCount <= 1) reasons.push("This is the last active location. At least one must stay active.");
  if (usage.activeProducts > 0) reasons.push(`${usage.activeProducts} active product(s) still ship from here.`);
  if (usage.unfulfilledShipments > 0) {
    reasons.push(`${usage.unfulfilledShipments} paid shipment(s) from here are not yet fulfilled.`);
  }
  return reasons;
}

export function hardDeleteBlockers(input: LocationGuardInput): string[] {
  const reasons: string[] = [];
  if (input.isActive && input.activeLocationCount <= 1) reasons.push("This is the last active location.");
  if (input.usage.totalProducts > 0 || input.usage.totalOrderItems > 0 || input.usage.totalShipments > 0) {
    reasons.push("This location has been used by products or orders, so it can only be deactivated (history is kept).");
  }
  return reasons;
}

/**
 * Chart colours by location index (position in the full, sort-ordered locations list, so a
 * location keeps its colour across every chart). Validated categorical palette (CVD-safe,
 * dataviz validator). Locations beyond the 8th fall back to a neutral grey; every location
 * chart also labels bars by name, so identity never relies on colour alone.
 */
export const LOCATION_PALETTE = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"];
export const LOCATION_OVERFLOW_COLOR = "#8f8c84";

export function paletteColor(index: number): string {
  return index >= 0 && index < LOCATION_PALETTE.length ? LOCATION_PALETTE[index] : LOCATION_OVERFLOW_COLOR;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
