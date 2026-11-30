// Group order lines into shipments: one shipment per origin location.

import { calculateShipmentFee, type DeliveryAddress, type DeliverySettings } from "./delivery.ts";
import { calculateTax } from "./tax.ts";

export interface ShippableLine {
  locationId: string;
  locationName: string;
  locationSortOrder?: number;
  /** Line total after discount, kobo. */
  lineTotal: number;
}

export interface ShipmentGroup<L extends ShippableLine> {
  locationId: string;
  locationName: string;
  items: L[];
  itemsSubtotal: number;
}

/** Deterministic order (location sort_order, then name) so client and server number shipments identically. */
export function groupIntoShipments<L extends ShippableLine>(lines: L[]): ShipmentGroup<L>[] {
  const map = new Map<string, ShipmentGroup<L> & { sort: number }>();
  for (const line of lines) {
    let g = map.get(line.locationId);
    if (!g) {
      g = {
        locationId: line.locationId,
        locationName: line.locationName,
        items: [],
        itemsSubtotal: 0,
        sort: line.locationSortOrder ?? 0,
      };
      map.set(line.locationId, g);
    }
    g.items.push(line);
    g.itemsSubtotal += line.lineTotal;
  }
  return [...map.values()]
    .sort((a, b) => a.sort - b.sort || a.locationName.localeCompare(b.locationName))
    .map(({ sort: _sort, ...g }) => g);
}

export interface PricedShipment<L extends ShippableLine> extends ShipmentGroup<L> {
  deliveryFee: number;
}

export interface OrderTotals<L extends ShippableLine> {
  shipments: PricedShipment<L>[];
  itemsSubtotal: number;
  deliveryTotal: number;
  /** VAT on goods only (delivery is not taxed). */
  taxRateBps: number;
  taxTotal: number;
  grandTotal: number;
}

export interface OrderSettings extends DeliverySettings {
  /** settings.tax_rate_bps (750 = 7.5%). */
  taxRateBps: number;
}

export function computeOrderTotals<L extends ShippableLine>(
  lines: L[],
  address: DeliveryAddress | null,
  settings: OrderSettings,
  origins: Record<string, { lat: number | null; lng: number | null } | undefined> = {},
): OrderTotals<L> {
  const shipments = groupIntoShipments(lines).map((g) => ({
    ...g,
    deliveryFee: calculateShipmentFee(
      { locationId: g.locationId, origin: origins[g.locationId] ?? null, itemsSubtotal: g.itemsSubtotal },
      address,
      settings,
    ),
  }));
  const itemsSubtotal = shipments.reduce((s, g) => s + g.itemsSubtotal, 0);
  const deliveryTotal = shipments.reduce((s, g) => s + g.deliveryFee, 0);
  const taxTotal = calculateTax(itemsSubtotal, settings.taxRateBps);
  return {
    shipments,
    itemsSubtotal,
    deliveryTotal,
    taxRateBps: settings.taxRateBps,
    taxTotal,
    grandTotal: itemsSubtotal + deliveryTotal + taxTotal,
  };
}
