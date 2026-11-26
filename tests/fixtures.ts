// Test fixtures. Locations are fixtures with generated names, never real city literals:
// the code must work for whatever cities the owner creates.
import type { Category, Location } from "@/lib/types";

let n = 0;
export function makeLocation(over: Partial<Location> = {}): Location {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    name: `Fixture City ${n}`,
    slug: `fixture-city-${n}`,
    state: `Fixture State ${n}`,
    lat: null,
    lng: null,
    delivery_estimate_text: `${n}–${n + 2} working days`,
    sort_order: n,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...over,
  };
}

export const perYardRule = { allowedYardages: [3, 4, 5, 6], pricingUnitYards: 1 };
export const perPieceRule = { allowedYardages: [6, 12], pricingUnitYards: 6 };

export function makeCategory(over: Partial<Category> = {}): Category {
  n += 1;
  return {
    id: `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    name: `Category ${n}`,
    slug: `category-${n}`,
    description: null,
    banner_image_url: null,
    tile_image_url: null,
    allowed_yardages: [3, 4, 5, 6],
    pricing_unit_yards: 1,
    sort_order: n,
    is_active: true,
    ...over,
  };
}
