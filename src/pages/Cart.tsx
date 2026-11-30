import { Link } from "react-router-dom";
import { MultiShipmentNotice, OrderSummaryRows, ShipmentGroups } from "@/components/cart/ShipmentGroups";
import { EmptyState, ErrorNote } from "@/components/ui/bits";
import { formatNaira } from "@/lib/format";
import { useCartPricing } from "@/lib/queries";
import { Seo } from "@/lib/seo";
import { useCart } from "@/store/cart";

export default function CartPage() {
  const lines = useCart((s) => s.lines);
  const pricing = useCartPricing(lines);
  const { totals } = pricing;
  const issues = pricing.lines.filter((l) => l.issue);

  return (
    <div className="container-site pb-32 pt-8 sm:pt-12 lg:pb-16">
      <Seo title="Your cart" noindex />
      <h1 className="text-4xl font-medium sm:text-5xl">Your cart</h1>
      {lines.length === 0 ? (
        <div className="mt-8">
          <EmptyState title="Your cart is empty" action={<Link to="/shop" className="btn-primary">Shop fabrics</Link>}>
            Choose a fabric and a length to get started.
          </EmptyState>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            <MultiShipmentNotice count={totals.shipments.length} />
            {pricing.hasIssues && <ErrorNote>Some items need your attention before checkout.</ErrorNote>}
            <ShipmentGroups shipments={totals.shipments} issues={issues} />
          </div>
          <aside className="card h-fit space-y-5 p-5 lg:sticky lg:top-28">
            <h2 className="text-2xl font-medium">Summary</h2>
            <OrderSummaryRows
              itemsSubtotal={totals.itemsSubtotal}
              discountTotal={pricing.discountTotal}
              deliveryTotal={totals.deliveryTotal}
              shipmentCount={totals.shipments.length}
              baseFee={pricing.baseDeliveryFee}
              taxTotal={totals.taxTotal}
              taxRateBps={totals.taxRateBps}
              grandTotal={totals.grandTotal}
            />
            <Link to="/checkout" className="btn-primary hidden w-full lg:inline-flex" aria-disabled={pricing.hasIssues} onClick={(e) => pricing.hasIssues && e.preventDefault()}>
              Checkout
            </Link>
            <p className="text-xs text-muted">Secure payment with Paystack. Prices are confirmed at checkout.</p>
          </aside>
        </div>
      )}
      {lines.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 pt-3 pb-safe backdrop-blur lg:hidden">
          <div className="flex items-center gap-3 pb-3">
            <div>
              <p className="text-xs text-muted">Total</p>
              <p className="text-lg font-semibold tabular-nums">{formatNaira(totals.grandTotal)}</p>
            </div>
            <Link to="/checkout" className="btn-primary h-12 flex-1" aria-disabled={pricing.hasIssues} onClick={(e) => pricing.hasIssues && e.preventDefault()}>
              Checkout
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
