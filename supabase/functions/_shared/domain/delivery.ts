// Delivery fees. One shipment per origin location; flat fee per shipment for now.

export interface DeliveryAddress {
  state: string;
  /** City / LGA */
  city: string;
  street: string;
  landmark?: string | null;
}

export interface ShipmentForFee {
  locationId: string;
  /** Origin coordinates (locations.lat/lng): unused today, ready for distance pricing. */
  origin?: { lat: number | null; lng: number | null } | null;
  itemsSubtotal: number;
}

export interface DeliverySettings {
  /** settings.base_delivery_fee, in kobo (default ₦5,000 = 500000). */
  baseDeliveryFee: number;
}

/**
 * THE single place a shipment's delivery fee is decided. Called by create-order on the
 * server (authoritative) and by the cart/checkout UI (display only).
 *
 * TODO(distance-pricing): charge by distance from the shipment's origin (locations.lat/lng)
 * to the customer's structured address (state → city/LGA → street). Plan: geocode the
 * address once at checkout, compute the distance per shipment, then map distance bands to
 * fees stored in a `delivery_fee_bands` table. Keep this signature so callers don't change.
 */
export function calculateShipmentFee(
  _shipment: ShipmentForFee,
  _address: DeliveryAddress | null,
  settings: DeliverySettings,
): number {
  return Math.max(0, Math.round(settings.baseDeliveryFee));
}

// ── Delivery estimates ──────────────────────────────────────────────────────
// Owner rule: same city as the customer → 1–2 days; anywhere else → 3–8 days (both editable
// in settings). "Same city" means the customer's state is the state the item ships from
// (e.g. an Ikeja, Lagos State address and the Lagos store). The typed city/LGA is not used.

export interface EstimateTexts {
  sameCity: string;
  otherCity: string;
}

export interface OriginPlace {
  name: string;
  state: string;
}

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export function isSameCity(origin: OriginPlace, address: Pick<DeliveryAddress, "state" | "city"> | null): boolean {
  const state = norm(address?.state);
  return state !== "" && state === norm(origin.state);
}

/** The estimate for one shipment, or null until the customer has picked their state. */
export function deliveryEstimate(
  origin: OriginPlace,
  address: Pick<DeliveryAddress, "state" | "city"> | null,
  texts: EstimateTexts,
): string | null {
  if (!norm(address?.state)) return null;
  return isSameCity(origin, address) ? texts.sameCity : texts.otherCity;
}

/** Before the address is known: "1–2 days within Lagos, 3–8 days elsewhere". */
export function estimateSummary(origin: OriginPlace, texts: EstimateTexts): string {
  return `${texts.sameCity} within ${origin.name}, ${texts.otherCity} elsewhere`;
}
