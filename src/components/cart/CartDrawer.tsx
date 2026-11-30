import { Link } from "react-router-dom";
import { Overlay } from "../ui/Overlay";
import { EmptyState } from "../ui/bits";
import { MultiShipmentNotice, OrderSummaryRows, ShipmentGroups } from "./ShipmentGroups";
import { useCart } from "@/store/cart";
import { useCartPricing } from "@/lib/queries";

export function CartDrawer() {
  const { lines, isOpen, close } = useCart();
  const pricing = useCartPricing(lines);
  const { totals } = pricing;
  const issues = pricing.lines.filter((l) => l.issue);

  return (
    <Overlay
      open={isOpen}
      onClose={close}
      title="Your cart"
      side="right"
      footer={
        lines.length > 0 && (
          <div className="space-y-3">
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
            <div className="grid grid-cols-2 gap-2">
              <Link to="/cart" onClick={close} className="btn-outline">
                View cart
              </Link>
              <Link to="/checkout" onClick={close} className="btn-primary" aria-disabled={pricing.hasIssues}>
                Checkout
              </Link>
            </div>
          </div>
        )
      }
    >
      <div className="space-y-4 p-4">
        {lines.length === 0 ? (
          <EmptyState title="Your cart is empty" action={<Link to="/shop" onClick={close} className="btn-primary">Shop fabrics</Link>}>
            Choose a fabric and a length to get started.
          </EmptyState>
        ) : (
          <>
            <MultiShipmentNotice count={totals.shipments.length} />
            <ShipmentGroups shipments={totals.shipments} issues={issues} compact />
          </>
        )}
      </div>
    </Overlay>
  );
}
