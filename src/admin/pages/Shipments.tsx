import { useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Printer } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { getOrderDetail, listLocations, listShipmentQueue, updateShipment } from "@/lib/api/admin";
import { formatDateTime } from "@/lib/format";
import type { ShipmentStatus } from "@/lib/types";
import { printPackingSlip } from "../components/PackingSlip";
import { SHIPMENT_STATUS_LABEL } from "@domain/orders.ts";
import { Confirm, errMsg, PageHeader, ShipmentPill, useToast } from "../ui";

/** One queue per location: e.g. Lagos staff see only Lagos shipments waiting to be packed. */
export default function Shipments() {
  const qc = useQueryClient();
  const toast = useToast();
  const locations = useQuery({ queryKey: ["locations", "all"], queryFn: listLocations });
  // Everyone sees every location; the chips just filter the queue.
  const [locationId, setLocationId] = useState<string | null>(null);
  const [tab, setTab] = useState<"to_pack" | "shipped" | "delivered">("to_pack");

  const statuses: ShipmentStatus[] = tab === "to_pack" ? ["processing"] : tab === "shipped" ? ["shipped"] : ["delivered"];
  const queue = useQuery({ queryKey: ["queue", locationId, tab], queryFn: () => listShipmentQueue(locationId, statuses) });

  const [pending, setPending] = useState<{ id: string; status: ShipmentStatus; label: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const advance = async (id: string, status: ShipmentStatus) => {
    setBusy(true);
    try {
      await updateShipment(id, status);
      toast.show(`Marked ${SHIPMENT_STATUS_LABEL[status].toLowerCase()}`);
      qc.invalidateQueries({ queryKey: ["queue"] });
    } catch (e) {
      toast.show(errMsg(e), true);
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  return (
    <div>
      <PageHeader title="Shipments" subtitle="Paid shipments from every location. Use the chips to focus on one city." />
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Location">
        <button role="tab" aria-selected={locationId === null} onClick={() => setLocationId(null)} className={clsx("chip shrink-0", locationId === null && "chip-active")}>
          All locations
        </button>
        {locations.data?.map((l) => (
          <button key={l.id} role="tab" aria-selected={l.id === locationId} onClick={() => setLocationId(l.id)} className={clsx("chip shrink-0", l.id === locationId && "chip-active")}>
            {l.name}{!l.is_active && " (inactive)"}
          </button>
        ))}
      </div>
      <div className="mb-4 flex gap-1 rounded-full bg-white p-1 text-sm shadow-soft sm:w-fit" role="tablist" aria-label="Stage">
        {([["to_pack", "To pack"], ["shipped", "Shipped"], ["delivered", "Delivered"]] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={clsx("min-h-[40px] flex-1 rounded-full px-4", tab === k ? "bg-ink text-white" : "text-muted")}>{label}</button>
        ))}
      </div>

      <ul className="space-y-3">
        {queue.isLoading && <li className="text-sm text-muted">Loading…</li>}
        {queue.data?.length === 0 && <li className="rounded-card border border-line bg-white p-6 text-center text-sm text-muted">Nothing here. 🎉</li>}
        {queue.data?.map((s) => (
          <li key={s.id} className="rounded-card border border-line bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <Link to={`/admin/orders/${s.order.id}`} className="font-medium underline-offset-2 hover:underline">{s.order.order_number} · {s.order.customer_name}</Link>
                <p className="text-xs text-muted">Paid {s.order.paid_at && formatDateTime(s.order.paid_at)} · to {s.order.address_city}, {s.order.address_state} · {s.order.phone}</p>
              </div>
              <ShipmentPill s={s.status} prefix={`${s.location_name} · Shipment ${s.sequence}`} />
            </div>
            <ul className="mt-2 text-sm">
              {s.order_items.map((i, k) => <li key={k}>• {i.product_name}: {i.yards} yds × {i.quantity}</li>)}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              {s.status === "processing" && <button className="btn-primary h-10 min-h-0 px-4 text-xs" onClick={() => setPending({ id: s.id, status: "shipped", label: `${s.order.order_number} · ${s.location_name} shipment ${s.sequence}` })}>Mark shipped</button>}
              {s.status === "shipped" && <button className="btn-primary h-10 min-h-0 px-4 text-xs" onClick={() => setPending({ id: s.id, status: "delivered", label: `${s.order.order_number} · ${s.location_name} shipment ${s.sequence}` })}>Mark delivered</button>}
              <button
                className="btn-ghost h-10 min-h-0 px-3 text-xs"
                onClick={async () => {
                  const d = await getOrderDetail(s.order.id);
                  const sh = d.shipments.find((x) => x.id === s.id)!;
                  printPackingSlip(d.order, sh, d.items.filter((i) => i.shipment_id === s.id), d.shipments.length);
                }}
              >
                <Printer className="h-4 w-4" /> Packing slip
              </button>
            </div>
          </li>
        ))}
      </ul>
      <Confirm
        open={pending !== null}
        title={pending ? `Mark ${SHIPMENT_STATUS_LABEL[pending.status].toLowerCase()}?` : ""}
        confirmLabel={pending ? `Mark ${SHIPMENT_STATUS_LABEL[pending.status].toLowerCase()}` : ""}
        busy={busy}
        onConfirm={() => pending && advance(pending.id, pending.status)}
        onClose={() => setPending(null)}
      >
        <p>
          {pending?.label} will be marked <strong>{pending && SHIPMENT_STATUS_LABEL[pending.status].toLowerCase()}</strong>. The customer sees this on their
          tracking page.
        </p>
      </Confirm>
      {toast.node}
    </div>
  );
}
