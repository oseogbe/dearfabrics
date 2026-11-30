import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, MapPin, Package, Printer } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PageSpinner } from "@/components/brand/Brand";
import { addOrderNote, cancelOrder, cancelShipment, getOrderDetail, recordRefund, updateShipment } from "@/lib/api/admin";
import { formatDateTime, formatNaira, nairaToKobo, whatsappLink } from "@/lib/format";
import type { OrderEvent, OrderItem, Shipment, ShipmentStatus } from "@/lib/types";
import { allowedShipmentTransitions, fulfilmentSummary, SHIPMENT_STATUS_LABEL } from "@domain/orders.ts";
import { yardageOptionLabel } from "@domain/yardage.ts";
import { formatTaxRate } from "@domain/tax.ts";
import { printPackingSlip } from "../components/PackingSlip";
import { Card, Confirm, errMsg, Money, PageHeader, PaymentPill, Pill, ShipmentPill, useToast } from "../ui";

export default function OrderDetail() {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["order", id], queryFn: () => getOrderDetail(id) });
  const [cancelTarget, setCancelTarget] = useState<{ kind: "order" } | { kind: "shipment"; shipment: Shipment } | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);

  if (q.isLoading || !q.data) return <PageSpinner />;
  const { order: o, shipments, items, events } = q.data;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["order", id] });
    qc.invalidateQueries({ queryKey: ["orders"] });
  };
  const summary = fulfilmentSummary(shipments.map((s) => s.status), o.payment_status);
  const wa = whatsappLink(o.phone.replace(/^0/, "234"), `Hello ${o.customer_name.split(" ")[0]}, this is Dear Fabrics about order ${o.order_number}.`);

  return (
    <div className="max-w-5xl space-y-5">
      <Link to="/admin/orders" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" /> Orders</Link>
      <PageHeader
        title={`Order ${o.order_number}`}
        subtitle={`Placed ${formatDateTime(o.created_at)}${o.paid_at ? ` · paid ${formatDateTime(o.paid_at)}` : ""}`}
        actions={
          <>
            <PaymentPill s={o.payment_status} />
            <Pill t="ink">{summary}</Pill>
          </>
        }
      />
      {o.stock_shortfall && (
        <p className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900"><AlertTriangle className="h-4 w-4 shrink-0" /> Stock shortfall: payment arrived when there weren't enough yards left. Contact the customer or refund.</p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          {shipments.map((s) => (
            <ShipmentPanel
              key={s.id}
              shipment={s}
              total={shipments.length}
              items={items.filter((i) => i.shipment_id === s.id)}
              events={events.filter((e) => e.shipment_id === s.id)}
              paid={o.payment_status === "paid"}
              onPrint={() => printPackingSlip(o, s, items.filter((i) => i.shipment_id === s.id), shipments.length)}
              onCancel={() => setCancelTarget({ kind: "shipment", shipment: s })}
              onChanged={(m) => { toast.show(m); refresh(); }}
              onError={(m) => toast.show(m, true)}
              orderId={o.id}
            />
          ))}
        </div>

        <div className="space-y-5">
          <Card title="Customer">
            <div className="space-y-1 text-sm">
              <p className="font-medium">{o.customer_name}</p>
              <p><a className="underline" href={`mailto:${o.email}`}>{o.email}</a></p>
              <p><a className="underline" href={`tel:${o.phone}`}>{o.phone}</a>{wa && <> · <a className="underline" href={wa} target="_blank" rel="noreferrer">WhatsApp</a></>}</p>
              <p className="flex gap-1.5 pt-2 text-muted"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /> <span>{o.address_street}, {o.address_city}, {o.address_state}{o.address_landmark && <><br />Landmark: {o.address_landmark}</>}</span></p>
              {o.customer_note && <p className="rounded-lg bg-cream p-2 text-xs">“{o.customer_note}”</p>}
            </div>
          </Card>
          <Card title="Payment">
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Items</dt><dd><Money k={o.items_subtotal} /></dd></div>
              {o.discount_total > 0 && <div className="flex justify-between"><dt className="text-muted">Campaign discount (incl.)</dt><dd><Money k={o.discount_total} /></dd></div>}
              <div className="flex justify-between"><dt className="text-muted">Delivery ({shipments.length} × shipment)</dt><dd><Money k={o.delivery_total} /></dd></div>
              {o.tax_total > 0 && <div className="flex justify-between"><dt className="text-muted">VAT ({formatTaxRate(o.tax_rate_bps)})</dt><dd><Money k={o.tax_total} /></dd></div>}
              <div className="flex justify-between border-t border-line pt-1.5 font-semibold"><dt>Total</dt><dd><Money k={o.grand_total} /></dd></div>
              {o.paid_amount != null && <div className="flex justify-between"><dt className="text-muted">Paid</dt><dd><Money k={o.paid_amount} /></dd></div>}
              {o.refunded_amount > 0 && <div className="flex justify-between text-red-800"><dt>Refunded</dt><dd><Money k={o.refunded_amount} /></dd></div>}
              <div className="pt-2 text-xs text-muted">Paystack ref: <code className="break-all">{o.paystack_reference}</code></div>
              {o.cancel_reason && <div className="text-xs text-muted">Cancelled: {o.cancel_reason}</div>}
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              {o.paid_at && <button className="btn-outline h-10 min-h-0 px-4 text-xs" onClick={() => setRefundOpen(true)}>Record refund</button>}
              {(o.payment_status === "paid" || o.payment_status === "pending_payment") && (
                <button className="btn h-10 min-h-0 border border-red-300 px-4 text-xs text-red-800 hover:bg-red-50" onClick={() => setCancelTarget({ kind: "order" })}>Cancel order</button>
              )}
            </div>
            <p className="mt-2 text-xs text-muted">Refunds are made in the Paystack dashboard. Record them here.</p>
          </Card>
          <NotesCard orderId={o.id} events={events.filter((e) => !e.shipment_id)} onAdded={refresh} />
        </div>
      </div>

      {cancelTarget && (
        <CancelDialog
          target={cancelTarget}
          paid={!!o.paid_at}
          maxRefund={(o.paid_amount ?? 0) - o.refunded_amount}
          items={items}
          onClose={() => setCancelTarget(null)}
          onDone={(m) => { setCancelTarget(null); toast.show(m); refresh(); }}
          onError={(m) => toast.show(m, true)}
          orderId={o.id}
        />
      )}
      {refundOpen && <RefundDialog orderId={o.id} max={(o.paid_amount ?? 0) - o.refunded_amount} onClose={() => setRefundOpen(false)} onDone={() => { setRefundOpen(false); toast.show("Refund recorded"); refresh(); }} onError={(m) => toast.show(m, true)} />}
      {toast.node}
    </div>
  );
}

function ShipmentPanel({ shipment: s, total, items, events, paid, onPrint, onCancel, onChanged, onError, orderId }: {
  shipment: Shipment; total: number; items: OrderItem[]; events: OrderEvent[]; paid: boolean; orderId: string;
  onPrint: () => void; onCancel: () => void; onChanged: (m: string) => void; onError: (m: string) => void;
}) {
  const [tracking, setTracking] = useState(s.tracking_note ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [confirmStatus, setConfirmStatus] = useState<ShipmentStatus | null>(null);
  const next = allowedShipmentTransitions(s.status).filter((t) => t !== "cancelled");
  const go = async (status: ShipmentStatus) => {
    setBusy(true);
    try {
      await updateShipment(s.id, status, tracking);
      onChanged(`${s.location_name} marked ${SHIPMENT_STATUS_LABEL[status].toLowerCase()}`);
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(false);
      setConfirmStatus(null);
    }
  };
  return (
    <Card
      title={<span className="flex items-center gap-2"><Package className="h-4 w-4 text-amber-deep" /> Shipment {s.sequence} of {total} · {s.location_name}</span>}
      actions={<ShipmentPill s={s.status} />}
    >
      <ul className="divide-y divide-line text-sm">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-3 py-2">
            {i.image_url && <img src={i.image_url} alt="" className="h-12 w-10 rounded object-cover" />}
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{i.product_name}</span>
              <span className="block text-xs text-muted">
                {yardageOptionLabel({ pricingUnitYards: i.pricing_unit_yards }, i.yards)} × {i.quantity} = {i.yards * i.quantity} yds · {formatNaira(i.unit_price)}/{i.pricing_unit_yards === 1 ? "yd" : `${i.pricing_unit_yards} yds`}
                {i.discount_per_unit > 0 && ` −${formatNaira(i.discount_per_unit)} (${i.campaign_name})`}
                {i.restocked && " · restocked"}
              </span>
            </span>
            <Money k={i.line_total} />
          </li>
        ))}
      </ul>
      <div className="mt-2 flex justify-between border-t border-line pt-2 text-sm text-muted"><span>Shipment fee</span><Money k={s.delivery_fee} /></div>

      {paid && s.status !== "cancelled" && (
        <div className="mt-4 space-y-3 rounded-xl bg-cream p-3">
          <label className="block text-sm">
            <span className="label">Tracking note (customer sees this)</span>
            <input className="input" value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="e.g. GIG Logistics waybill 12345" />
          </label>
          <div className="flex flex-wrap gap-2">
            {next.map((t) => (
              <button key={t} className="btn-primary h-10 min-h-0 px-4 text-xs" disabled={busy} onClick={() => setConfirmStatus(t)}>Mark {SHIPMENT_STATUS_LABEL[t].toLowerCase()}</button>
            ))}
            {tracking !== (s.tracking_note ?? "") && <button className="btn-outline h-10 min-h-0 px-4 text-xs" disabled={busy} onClick={() => go(s.status)}>Save tracking note</button>}
            <button className="btn-ghost h-10 min-h-0 px-3 text-xs" onClick={onPrint}><Printer className="h-4 w-4" /> Packing slip</button>
            {s.status !== "delivered" && <button className="btn-ghost h-10 min-h-0 px-3 text-xs text-red-800" onClick={onCancel}>Cancel shipment</button>}
          </div>
        </div>
      )}

      <Confirm
        open={confirmStatus !== null}
        title={confirmStatus ? `Mark ${SHIPMENT_STATUS_LABEL[confirmStatus].toLowerCase()}?` : ""}
        confirmLabel={confirmStatus ? `Mark ${SHIPMENT_STATUS_LABEL[confirmStatus].toLowerCase()}` : ""}
        busy={busy}
        onConfirm={() => confirmStatus && go(confirmStatus)}
        onClose={() => setConfirmStatus(null)}
      >
        <p>
          Shipment {s.sequence} of {total} from {s.location_name} will be marked{" "}
          <strong>{confirmStatus && SHIPMENT_STATUS_LABEL[confirmStatus].toLowerCase()}</strong>. The customer sees this on their tracking page.
        </p>
        {tracking !== (s.tracking_note ?? "") && <p className="text-muted">Your edited tracking note will be saved with it.</p>}
      </Confirm>

      <div className="mt-4">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Timeline</p>
        <ol className="space-y-1 text-xs">
          {events.length === 0 && <li className="text-muted">No updates yet.</li>}
          {events.map((e) => (
            <li key={e.id}><span className="text-muted">{formatDateTime(e.created_at)}</span> · {e.message} {e.is_internal && <Pill>internal</Pill>}</li>
          ))}
        </ol>
        <form
          className="mt-2 flex gap-2"
          onSubmit={async (ev) => {
            ev.preventDefault();
            if (!note.trim()) return;
            try {
              await addOrderNote(orderId, note, s.id, true);
              setNote("");
              onChanged("Note added");
            } catch (e) {
              onError(errMsg(e));
            }
          }}
        >
          <label className="sr-only" htmlFor={`note-${s.id}`}>Internal note</label>
          <input id={`note-${s.id}`} className="input min-h-[40px] py-1.5 text-sm" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Internal note for this shipment" />
          <button className="btn-outline h-10 min-h-0 px-4 text-xs">Add</button>
        </form>
      </div>
    </Card>
  );
}

function NotesCard({ orderId, events, onAdded }: { orderId: string; events: OrderEvent[]; onAdded: () => void }) {
  const [msg, setMsg] = useState("");
  const [internal, setInternal] = useState(true);
  return (
    <Card title="Order timeline & notes">
      <ol className="space-y-1.5 text-xs">
        {events.map((e) => (
          <li key={e.id}><span className="text-muted">{formatDateTime(e.created_at)}</span> · {e.message} {e.is_internal && <Pill>internal</Pill>}</li>
        ))}
      </ol>
      <form
        className="mt-3 space-y-2"
        onSubmit={async (ev) => {
          ev.preventDefault();
          if (!msg.trim()) return;
          await addOrderNote(orderId, msg, null, internal);
          setMsg("");
          onAdded();
        }}
      >
        <label className="sr-only" htmlFor="order-note">Note</label>
        <textarea id="order-note" rows={2} className="input text-sm" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Add a note…" />
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="h-4 w-4 accent-ink" checked={internal} onChange={(e) => setInternal(e.target.checked)} /> Internal only</label>
          <button className="btn-outline h-9 min-h-0 px-4 text-xs">Add note</button>
        </div>
      </form>
    </Card>
  );
}

function CancelDialog({ target, paid, maxRefund, items, onClose, onDone, onError, orderId }: {
  target: { kind: "order" } | { kind: "shipment"; shipment: Shipment }; paid: boolean; maxRefund: number; items: OrderItem[]; orderId: string;
  onClose: () => void; onDone: (m: string) => void; onError: (m: string) => void;
}) {
  const affected = target.kind === "shipment" ? items.filter((i) => i.shipment_id === target.shipment.id) : items;
  const suggested = target.kind === "shipment" ? Math.min(maxRefund, target.shipment.items_subtotal + target.shipment.delivery_fee) : maxRefund;
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState(paid ? String(suggested / 100) : "0");
  const [busy, setBusy] = useState(false);
  const yards = affected.filter((i) => !i.restocked).reduce((s, i) => s + i.yards * i.quantity, 0);
  return (
    <Confirm
      open
      danger
      busy={busy}
      title={target.kind === "order" ? "Cancel the whole order?" : `Cancel the ${target.shipment.location_name} shipment?`}
      confirmLabel="Yes, cancel"
      onClose={onClose}
      onConfirm={async () => {
        setBusy(true);
        try {
          const kobo = paid ? nairaToKobo(Number(refund) || 0) : 0;
          const r = target.kind === "order" ? await cancelOrder(orderId, reason, kobo) : await cancelShipment(target.shipment.id, reason, kobo);
          onDone(`Cancelled${r.restocked_yards ? `; ${r.restocked_yards} yds restocked` : ""}`);
        } catch (e) {
          onError(errMsg(e));
          setBusy(false);
        }
      }}
    >
      <p>{paid ? <>This restocks <strong>{yards} yards</strong> across {affected.length} line(s).</> : "This order wasn't paid, so no stock needs restocking."}</p>
      <label className="block"><span className="label">Reason</span><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. customer request" /></label>
      {paid && (
        <label className="block">
          <span className="label">Refund amount to record (₦)</span>
          <input className="input" inputMode="decimal" value={refund} onChange={(e) => setRefund(e.target.value)} />
          <span className="mt-1 block text-xs text-muted">Suggested {formatNaira(suggested)}{target.kind === "shipment" && " (items + this shipment's delivery fee)"}. Make the refund in Paystack, then record it here. Enter 0 for no refund.</span>
        </label>
      )}
    </Confirm>
  );
}

function RefundDialog({ orderId, max, onClose, onDone, onError }: { orderId: string; max: number; onClose: () => void; onDone: () => void; onError: (m: string) => void }) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Confirm
      open
      busy={busy}
      title="Record a refund"
      confirmLabel="Record refund"
      onClose={onClose}
      onConfirm={async () => {
        setBusy(true);
        try {
          await recordRefund(orderId, nairaToKobo(Number(amount) || 0), note);
          onDone();
        } catch (e) {
          onError(errMsg(e));
          setBusy(false);
        }
      }}
    >
      <p>Up to {formatNaira(max)} can still be refunded. Make the refund in the Paystack dashboard first.</p>
      <label className="block"><span className="label">Amount (₦)</span><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <label className="block"><span className="label">Note</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></label>
    </Confirm>
  );
}
