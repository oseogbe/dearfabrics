import { Info, Package, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { QuantityStepper } from "../ui/bits";
import { formatNaira, pluralize } from "@/lib/format";
import { bestSrc } from "@/lib/images";
import { useActiveLocations, useSettings, type PricedCartLine } from "@/lib/queries";
import { useCart } from "@/store/cart";
import { yardageOptionLabel } from "@domain/yardage.ts";
import type { PricedShipment } from "@domain/shipments.ts";
import { deliveryEstimate, estimateSummary } from "@domain/delivery.ts";
import { formatTaxRate } from "@domain/tax.ts";

export function MultiShipmentNotice({ count }: { count: number }) {
  if (count < 2) return null;
  return (
    <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-ink" role="note">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-deep" aria-hidden />
      <p>
        Your items ship from {count} locations and will arrive as {count} separate packages.
      </p>
    </div>
  );
}

export function ShipmentGroups({
  shipments,
  issues = [],
  editable = true,
  compact = false,
  address = null,
}: {
  shipments: PricedShipment<PricedCartLine>[];
  issues?: PricedCartLine[];
  editable?: boolean;
  compact?: boolean;
  /** Customer's state once known (checkout), for a precise estimate per shipment. */
  address?: { state: string; city: string } | null;
}) {
  const { setQuantity, remove } = useCart();
  const locations = useActiveLocations();
  const settings = useSettings().data;
  const texts = { sameCity: settings?.delivery_estimate_same_city ?? "1–2 days", otherCity: settings?.delivery_estimate_other_city ?? "3–8 days" };
  const estimate = (id: string) => {
    const loc = locations.data?.find((l) => l.id === id);
    if (!loc) return null;
    const exact = deliveryEstimate(loc, address, texts);
    return exact ? `Est. delivery ${exact}` : `Est. ${estimateSummary(loc, texts)}`;
  };

  return (
    <div className="space-y-4">
      {shipments.map((s, i) => (
        <section key={s.locationId} className="rounded-card border border-line bg-white" aria-labelledby={`ship-${s.locationId}`}>
          <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
            <h3 id={`ship-${s.locationId}`} className="flex items-center gap-2 font-sans text-sm font-semibold">
              <Package className="h-4 w-4 text-amber-deep" aria-hidden />
              Shipment {i + 1} of {shipments.length} · Ships from {s.locationName}
            </h3>
            {estimate(s.locationId) && <span className="text-xs text-muted">{estimate(s.locationId)}</span>}
          </header>
          <ul className="divide-y divide-line">
            {s.items.map((l) => (
              <CartLineRow key={l.key} line={l} editable={editable} compact={compact} onQty={(q) => setQuantity(l.key, q)} onRemove={() => remove(l.key)} />
            ))}
          </ul>
          <footer className="space-y-1 border-t border-line bg-cream/60 px-4 py-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">Items</span>
              <span className="tabular-nums">{formatNaira(s.itemsSubtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Delivery</span>
              <span className="tabular-nums">{formatNaira(s.deliveryFee)}</span>
            </div>
          </footer>
        </section>
      ))}
      {issues.length > 0 && (
        <section className="rounded-card border border-red-200 bg-red-50/50" aria-label="Items that need your attention">
          <ul className="divide-y divide-red-100">
            {issues.map((l) => (
              <CartLineRow key={l.key} line={l} editable={editable} compact={compact} onQty={(q) => setQuantity(l.key, q)} onRemove={() => remove(l.key)} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function CartLineRow({
  line: l,
  editable,
  compact,
  onQty,
  onRemove,
}: {
  line: PricedCartLine;
  editable: boolean;
  compact: boolean;
  onQty: (q: number) => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex gap-3 p-4">
      <Link to={`/product/${l.slug}`} className="shrink-0">
        {l.imageUrl ? (
          <img src={bestSrc({ url: l.imageUrl, variants: null }, 400)} alt="" className={compact ? "h-20 w-16 rounded-lg object-cover" : "h-24 w-[76px] rounded-xl object-cover"} />
        ) : (
          <div className="h-24 w-[76px] rounded-xl bg-cream-200" />
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex justify-between gap-2">
          <div className="min-w-0">
            <Link to={`/product/${l.slug}`} className="item-name line-clamp-2 text-lg leading-snug hover:underline">
              {l.name}
            </Link>
            <p className="mt-0.5 text-xs text-muted">
              {yardageOptionLabel({ pricingUnitYards: l.pricingUnitYards }, l.yards)} · {l.categoryName}
            </p>
            {l.campaignName && l.discountPerUnit > 0 && <p className="mt-0.5 text-xs font-medium text-amber-deep">{l.campaignName}</p>}
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold tabular-nums">{formatNaira(l.lineTotal)}</p>
            {l.lineTotalBefore > l.lineTotal && <s className="text-xs text-muted tabular-nums">{formatNaira(l.lineTotalBefore)}</s>}
          </div>
        </div>
        {l.issue && <p className="mt-1 text-xs font-medium text-red-800">{l.issue}</p>}
        <div className="mt-auto flex items-center justify-between pt-2">
          {editable ? (
            <QuantityStepper value={l.quantity} onChange={onQty} size="sm" label={`Quantity of ${l.name}`} />
          ) : (
            <span className="text-xs text-muted">Qty {l.quantity}</span>
          )}
          {editable && (
            <button type="button" onClick={onRemove} className="btn-ghost h-10 px-2 text-xs text-muted" aria-label={`Remove ${l.name}`}>
              <Trash2 className="h-4 w-4" /> <span className="hidden sm:inline">Remove</span>
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

export function OrderSummaryRows({
  itemsSubtotal,
  discountTotal,
  deliveryTotal,
  shipmentCount,
  baseFee,
  taxTotal,
  taxRateBps,
  grandTotal,
}: {
  itemsSubtotal: number;
  discountTotal: number;
  deliveryTotal: number;
  shipmentCount: number;
  baseFee: number;
  taxTotal: number;
  taxRateBps: number;
  grandTotal: number;
}) {
  const allBase = deliveryTotal === shipmentCount * baseFee;
  return (
    <dl className="space-y-2 text-sm">
      <div className="flex justify-between">
        <dt className="text-muted">Subtotal</dt>
        <dd className="tabular-nums">{formatNaira(itemsSubtotal)}</dd>
      </div>
      {discountTotal > 0 && (
        <div className="flex justify-between text-amber-deep">
          <dt>Campaign savings (already applied)</dt>
          <dd className="tabular-nums">{formatNaira(discountTotal)}</dd>
        </div>
      )}
      {shipmentCount > 0 && (
        <div className="flex justify-between">
          <dt className="text-muted">
            Delivery ({allBase ? `${pluralize(shipmentCount, "shipment")} × ${formatNaira(baseFee)}` : pluralize(shipmentCount, "shipment")})
          </dt>
          <dd className="tabular-nums">{formatNaira(deliveryTotal)}</dd>
        </div>
      )}
      {taxTotal > 0 && (
        <div className="flex justify-between">
          <dt className="text-muted">VAT ({formatTaxRate(taxRateBps)})</dt>
          <dd className="tabular-nums">{formatNaira(taxTotal)}</dd>
        </div>
      )}
      <div className="flex justify-between border-t border-line pt-3 text-base font-semibold">
        <dt>Total</dt>
        <dd className="tabular-nums">{formatNaira(grandTotal)}</dd>
      </div>
    </dl>
  );
}
