// Order / shipment status helpers.

export type PaymentStatus = "pending_payment" | "paid" | "cancelled" | "refunded";
export type ShipmentStatus = "processing" | "shipped" | "delivered" | "cancelled";

export type FulfilmentSummary =
  | "Awaiting payment"
  | "Processing"
  | "Partially shipped"
  | "Shipped"
  | "Partially delivered"
  | "Fulfilled"
  | "Cancelled";

/** Derived order-level fulfilment label from its shipments. Cancelled shipments are ignored. */
export function fulfilmentSummary(
  statuses: ShipmentStatus[],
  paymentStatus: PaymentStatus = "paid",
): FulfilmentSummary {
  if (paymentStatus === "pending_payment") return "Awaiting payment";
  if (paymentStatus === "cancelled") return "Cancelled";
  const live = statuses.filter((s) => s !== "cancelled");
  if (live.length === 0) return "Cancelled";
  const delivered = live.filter((s) => s === "delivered").length;
  const shippedOrBetter = live.filter((s) => s === "shipped" || s === "delivered").length;
  if (delivered === live.length) return "Fulfilled";
  if (delivered > 0) return "Partially delivered";
  if (shippedOrBetter === live.length) return "Shipped";
  if (shippedOrBetter > 0) return "Partially shipped";
  return "Processing";
}

const NEXT: Record<ShipmentStatus, ShipmentStatus[]> = {
  processing: ["shipped", "delivered", "cancelled"],
  shipped: ["delivered", "processing"],
  delivered: ["shipped"],
  cancelled: [],
};

export function allowedShipmentTransitions(from: ShipmentStatus): ShipmentStatus[] {
  return NEXT[from];
}

export const SHIPMENT_STATUS_LABEL: Record<ShipmentStatus, string> = {
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending_payment: "Awaiting payment",
  paid: "Paid",
  cancelled: "Cancelled",
  refunded: "Refunded",
};
