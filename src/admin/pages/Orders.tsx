import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { listLocations, listOrders } from "@/lib/api/admin";
import { formatDateTime, fromLagosInput } from "@/lib/format";
import { fulfilmentSummary } from "@domain/orders.ts";
import { downloadCsv, Money, PageHeader, PaymentPill, Pill, ShipmentPill } from "../ui";

export default function Orders() {
  const [params, setParams] = useSearchParams();
  const set = (k: string, v: string) => {
    const n = new URLSearchParams(params);
    if (v) n.set(k, v);
    else n.delete(k);
    setParams(n, { replace: true });
  };
  const f = {
    q: params.get("q") ?? "",
    status: params.get("status") ?? "",
    locationId: params.get("location") ?? "",
    from: params.get("from") ? fromLagosInput(`${params.get("from")}T00:00`) : undefined,
    to: params.get("to") ? new Date(new Date(fromLagosInput(`${params.get("to")}T00:00`)).getTime() + 86_400_000).toISOString() : undefined,
  };
  const orders = useQuery({ queryKey: ["orders", f], queryFn: () => listOrders(f) });
  const locations = useQuery({ queryKey: ["locations", "all"], queryFn: listLocations });
  const rows = orders.data ?? [];

  const exportCsv = () =>
    downloadCsv("orders.csv", [
      ["Order", "Date", "Customer", "Email", "Phone", "State", "City", "Payment", "Fulfilment", "Shipments", "Items (₦)", "Delivery (₦)", "VAT (₦)", "Total (₦)", "Refunded (₦)"],
      ...rows.map((o) => [
        o.order_number, o.created_at, o.customer_name, o.email, o.phone, o.address_state, o.address_city, o.payment_status,
        fulfilmentSummary(o.shipments.map((s) => s.status), o.payment_status), o.shipments.map((s) => s.location_name).join(" + "),
        o.items_subtotal / 100, o.delivery_total / 100, o.tax_total / 100, o.grand_total / 100, o.refunded_amount / 100,
      ]),
    ]);

  return (
    <div>
      <PageHeader title="Orders" subtitle={`${rows.length} shown`} actions={<><Link to="/admin/shipments" className="btn-outline">Shipment queues</Link><button className="btn-ghost" onClick={exportCsv}>Export CSV</button></>} />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <input className="input" type="search" placeholder="Order #, name, phone…" aria-label="Search orders" defaultValue={f.q} onChange={(e) => set("q", e.target.value)} />
        <select className="input" aria-label="Payment status" value={f.status} onChange={(e) => set("status", e.target.value)}>
          <option value="">All payments</option>
          <option value="paid">Paid</option>
          <option value="pending_payment">Awaiting payment</option>
          <option value="cancelled">Cancelled</option>
          <option value="refunded">Refunded</option>
        </select>
        <select className="input" aria-label="Origin location" value={f.locationId} onChange={(e) => set("location", e.target.value)}>
          <option value="">All origins</option>
          {locations.data?.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <input className="input" type="date" aria-label="From date" value={params.get("from") ?? ""} onChange={(e) => set("from", e.target.value)} />
        <input className="input" type="date" aria-label="To date" value={params.get("to") ?? ""} onChange={(e) => set("to", e.target.value)} />
      </div>

      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-white">
        {orders.isLoading && <li className="p-4 text-sm text-muted">Loading…</li>}
        {rows.map((o) => (
          <li key={o.id}>
            <Link to={`/admin/orders/${o.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-cream/60">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">
                  {o.order_number} · {o.customer_name} {o.stock_shortfall && <AlertTriangle className="inline h-4 w-4 text-red-700" aria-label="Stock shortfall" />}
                </span>
                <span className="block text-xs text-muted">{formatDateTime(o.created_at)} · {o.phone} · {o.address_city}, {o.address_state}</span>
              </span>
              <span className="flex flex-wrap gap-1">
                {[...o.shipments].sort((a, b) => a.sequence - b.sequence).map((s) => <ShipmentPill key={s.id} s={s.status} prefix={s.location_name} />)}
              </span>
              <span className="flex w-36 flex-col items-end gap-1">
                <Money k={o.grand_total} />
                <span className="flex gap-1">
                  <PaymentPill s={o.payment_status} />
                  {o.payment_status === "paid" && <Pill>{fulfilmentSummary(o.shipments.map((s) => s.status))}</Pill>}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {!orders.isLoading && rows.length === 0 && <li className="p-6 text-center text-sm text-muted">No orders match.</li>}
      </ul>
    </div>
  );
}
