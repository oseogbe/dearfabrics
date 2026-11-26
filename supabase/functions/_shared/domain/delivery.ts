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
