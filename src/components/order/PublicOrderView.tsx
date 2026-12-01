import clsx from "clsx";
import { CheckCircle2, Circle, Package, Truck } from "lucide-react";
import { Badge } from "../ui/bits";
import { formatDateTime, formatNaira, pluralize } from "@/lib/format";
import type { PublicOrder, PublicOrderItem, PublicShipment } from "@/lib/types";
import { fulfilmentSummary, SHIPMENT_STATUS_LABEL } from "@domain/orders.ts";
import { yardageOptionLabel } from "@domain/yardage.ts";
import { formatTaxRate } from "@domain/tax.ts";

const STEPS = ["processing", "shipped", "delivered"] as const;

/** The line's campaign saving, from the stored snapshot (plain arithmetic: never throws on old data). */
function itemSaving(i: PublicOrderItem): number {
  if (i.discount_per_unit <= 0 || i.pricing_unit_yards <= 0) return 0;
  return Math.round(i.discount_per_unit * (i.yards / i.pricing_unit_yards) * i.quantity);
}

export function fulfilmentOf(o: PublicOrder) {
  return fulfilmentSummary(o.shipments.map((s) => s.status), o.payment_status);
}

export function ShipmentTimeline({ s }: { s: PublicShipment }) {
  if (s.status === "cancelled") return <p className="text-sm text-red-800">This shipment was cancelled.</p>;
  const current = STEPS.indexOf(s.status as (typeof STEPS)[number]);
  return (
    <ol className="flex items-center gap-2 text-xs" aria-label="Shipment progress">
      {STEPS.map((step, i) => {
        const done = i <= current;
        return (
          <li key={step} className="flex flex-1 items-center gap-2">
            {done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-ink" aria-hidden /> : <Circle className="h-5 w-5 shrink-0 text-line-strong" aria-hidden />}
            <span className={clsx(done ? "font-semibold text-ink" : "text-muted")}>
              {SHIPMENT_STATUS_LABEL[step]}
              <span className="sr-only">{done ? " (done)" : " (pending)"}</span>
            </span>
            {i < STEPS.length - 1 && <span className={clsx("h-0.5 flex-1 rounded", i < current ? "bg-ink" : "bg-line")} aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

export function PublicShipments({ order }: { order: PublicOrder }) {
  const n = order.shipments.length;
  return (
    <div className="space-y-4">
      {order.shipments.map((s) => (
        <section key={s.id} className="card overflow-hidden" aria-labelledby={`s-${s.id}`}>
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
            <h3 id={`s-${s.id}`} className="flex items-center gap-2 font-sans text-sm font-semibold">
              <Package className="h-4 w-4 text-amber-deep" aria-hidden /> Shipment {s.sequence} of {n} · {s.location_name}
            </h3>
            <Badge tone={s.status === "delivered" ? "green" : s.status === "cancelled" ? "red" : s.status === "shipped" ? "ink" : "muted"}>
              {s.location_name} · {SHIPMENT_STATUS_LABEL[s.status]}
            </Badge>
          </header>
          <div className="space-y-4 px-5 py-4">
            {order.payment_status === "paid" && <ShipmentTimeline s={s} />}
            {s.delivery_estimate_text && s.status !== "delivered" && (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Truck className="h-4 w-4" aria-hidden /> Estimated delivery: {s.delivery_estimate_text}
              </p>
            )}
            {s.tracking_note && <p className="rounded-lg bg-cream px-3 py-2 text-sm"><span className="font-semibold">Tracking:</span> {s.tracking_note}</p>}
            <ul className="divide-y divide-line">
              {s.items.map((i, idx) => {
                const saving = itemSaving(i);
                return (
                  <li key={idx} className="flex items-center gap-3 py-3">
                    {i.image_url && <img src={i.image_url} alt="" className="h-16 w-[52px] rounded-lg object-cover" />}
                    <div className="min-w-0 flex-1">
                      <p className="item-name text-lg">{i.product_name}</p>
                      <p className="text-xs text-muted">
                        {yardageOptionLabel({ pricingUnitYards: i.pricing_unit_yards }, i.yards)} × {i.quantity}
                      </p>
                      {saving > 0 && (
                        <p className="mt-0.5 text-xs font-medium text-amber-deep">
                          {i.campaign_name ?? "Sale"}: −{formatNaira(saving)}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums">{formatNaira(i.line_total)}</p>
                      {saving > 0 && (
                        <p className="text-xs text-muted tabular-nums">
                          <span className="sr-only">Was </span>
                          <s>{formatNaira(i.line_total + saving)}</s>
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="flex justify-between border-t border-line pt-3 text-sm text-muted">
              <span>Delivery from {s.location_name}</span>
              <span className="tabular-nums">{formatNaira(s.delivery_fee)}</span>
            </div>
            {s.events.length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted">Shipment history</summary>
                <ul className="mt-2 space-y-1">
                  {s.events.map((e, k) => (
                    <li key={k} className="text-xs"><span className="text-muted">{formatDateTime(e.created_at)}</span> · {e.message}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}

export function PublicTotals({ order }: { order: PublicOrder }) {
  const n = order.shipments.length;
  return (
    <dl className="card space-y-2 p-5 text-sm">
      <div className="flex justify-between"><dt className="text-muted">Items</dt><dd className="tabular-nums">{formatNaira(order.items_subtotal)}</dd></div>
      <div className="flex justify-between"><dt className="text-muted">Delivery ({pluralize(n, "shipment")})</dt><dd className="tabular-nums">{formatNaira(order.delivery_total)}</dd></div>
      {order.tax_total > 0 && <div className="flex justify-between"><dt className="text-muted">VAT ({formatTaxRate(order.tax_rate_bps)})</dt><dd className="tabular-nums">{formatNaira(order.tax_total)}</dd></div>}
      {order.discount_total > 0 && <div className="flex justify-between gap-4 text-amber-deep"><dt>Sale savings <span className="text-xs">(already taken off items)</span></dt><dd className="tabular-nums">{formatNaira(order.discount_total)}</dd></div>}
      <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatNaira(order.grand_total)}</dd></div>
    </dl>
  );
}
