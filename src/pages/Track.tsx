import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { fulfilmentOf, PublicShipments, PublicTotals } from "@/components/order/PublicOrderView";
import { Badge, ErrorNote } from "@/components/ui/bits";
import { trackOrder } from "@/lib/api/orders";
import { formatDateTime } from "@/lib/format";
import { Seo } from "@/lib/seo";
import { PAYMENT_STATUS_LABEL } from "@domain/orders.ts";

export default function Track() {
  const [params] = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(params.get("order") ?? "");
  const [contact, setContact] = useState("");
  const m = useMutation({ mutationFn: () => trackOrder(orderNumber.trim(), contact.trim()) });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (orderNumber.trim() && contact.trim()) m.mutate();
  };

  const order = m.data;
  return (
    <div className="page-tinted bg-cream">
      <Seo title="Track your order" description="Track your Dear Fabrics order with your order number and email or phone." path="/track" />
      <div className="container-site max-w-3xl space-y-6 py-10 sm:py-16">
        <div>
          <p className="eyebrow">Order tracking</p>
          <h1 className="mt-2 text-4xl font-medium sm:text-5xl">Where's my fabric?</h1>
          <p className="mt-3 text-muted">Enter your order number and the email or phone you used at checkout.</p>
        </div>
        <form onSubmit={submit} className="card grid gap-4 p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label htmlFor="t-order" className="label">Order number</label>
            <input id="t-order" className="input" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="DF251123-1001" required autoComplete="off" />
          </div>
          <div>
            <label htmlFor="t-contact" className="label">Email or phone</label>
            <input id="t-contact" className="input" value={contact} onChange={(e) => setContact(e.target.value)} required autoComplete="email" />
          </div>
          <button className="btn-primary" disabled={m.isPending}>{m.isPending ? "Checking…" : "Track"}</button>
        </form>

        <div aria-live="polite">
          {m.isError && <ErrorNote>Something went wrong. Please try again.</ErrorNote>}
          {m.isSuccess && !order && <ErrorNote>We couldn't find an order with those details. Check the order number and contact, then try again.</ErrorNote>}
        </div>

        {order && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-medium">Order {order.order_number}</h2>
                <p className="text-sm text-muted">Placed {formatDateTime(order.created_at)}</p>
              </div>
              <div className="flex gap-2">
                <Badge tone={order.payment_status === "paid" ? "green" : "muted"}>{PAYMENT_STATUS_LABEL[order.payment_status]}</Badge>
                <Badge tone="ink" className="!normal-case !tracking-normal" >{fulfilmentOf(order)}</Badge>
              </div>
            </div>
            <PublicShipments order={order} />
            <PublicTotals order={order} />
          </div>
        )}
      </div>
    </div>
  );
}
