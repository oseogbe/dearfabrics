import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { PageSpinner, Spinner } from "@/components/brand/Brand";
import { fulfilmentOf, PublicShipments, PublicTotals } from "@/components/order/PublicOrderView";
import { Badge, EmptyState } from "@/components/ui/bits";
import { getOrderStatus } from "@/lib/api/orders";
import { formatDateTime } from "@/lib/format";
import { Seo } from "@/lib/seo";
import { safeStorage, useCart } from "@/store/cart";
import { PAYMENT_STATUS_LABEL } from "@domain/orders.ts";

/**
 * Paystack returns here (/order/:id?reference=…). We never trust the redirect: we poll the
 * order-status function, which asks Paystack (Verify Transaction) and reads the DB.
 */
export default function OrderConfirmation() {
  const { orderId = "" } = useParams();
  const started = useRef(Date.now());
  const clear = useCart((s) => s.clear);

  const q = useQuery({
    queryKey: ["order-status", orderId],
    queryFn: () => getOrderStatus(orderId),
    refetchInterval: (query) => {
      const o = query.state.data;
      if (o && o.payment_status !== "pending_payment") return false;
      return Date.now() - started.current < 3 * 60_000 ? 3000 : false;
    },
    retry: 1,
  });
  const order = q.data;

  useEffect(() => {
    if (order?.payment_status === "paid" && safeStorage.getItem("df-pending-order") === order.id) {
      clear();
      safeStorage.removeItem("df-pending-order");
    }
  }, [order, clear]);

  if (q.isLoading) return <PageSpinner />;
  if (!order) {
    return (
      <div className="container-site py-16">
        <Seo title="Order" noindex />
        <EmptyState title="We couldn't find that order" action={<Link to="/track" className="btn-primary">Track an order</Link>} />
      </div>
    );
  }

  const paid = order.payment_status === "paid";
  const pending = order.payment_status === "pending_payment";
  const timedOut = pending && Date.now() - started.current >= 3 * 60_000;

  return (
    <div className="page-tinted bg-cream">
      <Seo title={`Order ${order.order_number}`} noindex />
      <div className="container-site max-w-3xl space-y-6 py-10 sm:py-16">
        <div className="text-center">
          {paid ? (
            <CheckCircle2 className="mx-auto h-14 w-14 text-ink" aria-hidden />
          ) : pending ? (
            <Spinner label="Confirming your payment" />
          ) : (
            <XCircle className="mx-auto h-14 w-14 text-red-700" aria-hidden />
          )}
          <h1 className="mt-4 text-4xl font-medium sm:text-5xl" aria-live="polite">
            {paid ? `Thank you, ${order.customer_name.split(" ")[0]}!` : pending ? "Confirming your payment…" : "Payment not completed"}
          </h1>
          <p className="mt-3 text-muted">
            Order <strong className="text-ink">{order.order_number}</strong> · {formatDateTime(order.created_at)}
          </p>
          <div className="mt-3 flex justify-center gap-2">
            <Badge tone={paid ? "green" : pending ? "amber" : "red"}>{PAYMENT_STATUS_LABEL[order.payment_status]}</Badge>
            {paid && <Badge tone="muted">{fulfilmentOf(order)}</Badge>}
          </div>
          {paid && order.email && <p className="mt-4 text-sm text-muted">A confirmation has been sent to {order.email}.</p>}
          {paid && order.shipments.length > 1 && (
            <p className="mt-2 text-sm text-muted">Your order will arrive as {order.shipments.length} separate packages.</p>
          )}
          {pending && !timedOut && <p className="mt-4 text-sm text-muted">This usually takes a few seconds. Please don't close this page.</p>}
          {timedOut && (
            <p className="mt-4 flex items-center justify-center gap-2 text-sm text-muted">
              <Clock className="h-4 w-4" /> Still waiting for Paystack. If you were charged, your order will update automatically. Check back soon or contact us.
            </p>
          )}
          {order.payment_status === "cancelled" && (
            <div className="mt-6">
              <Link to="/checkout" className="btn-primary">Try again</Link>
            </div>
          )}
        </div>

        <PublicShipments order={order} />
        <PublicTotals order={order} />

        <div className="flex flex-wrap justify-center gap-3 pt-4">
          <Link to={`/track?order=${encodeURIComponent(order.order_number)}`} className="btn-outline">Track this order</Link>
          <Link to="/shop" className="btn-primary">Continue shopping</Link>
        </div>
      </div>
    </div>
  );
}
