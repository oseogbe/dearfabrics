import { useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getOrderDetail, listLocations, listShipmentQueue, updateShipment } from "@/lib/api/admin";
import { formatDateTime } from "@/lib/format";
import type { ShipmentStatus } from "@/lib/types";
import { useAuth } from "../auth";
import { printPackingSlip } from "../components/PackingSlip";
import { errMsg, PageHeader, ShipmentPill, useToast } from "../ui";

/** One queue per location: e.g. Lagos staff see only Lagos shipments waiting to be packed. */
export default function Shipments() {
  const { profile } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const locations = useQuery({ queryKey: ["locations", "all"], queryFn: listLocations });
  const [locationId, setLocationId] = useState<string>("");
  const [tab, setTab] = useState<"to_pack" | "shipped" | "delivered">("to_pack");

  useEffect(() => {
    if (!locationId && locations.data?.length) {
      const home = locations.data.find((l) => l.id === profile?.default_location_id);
      setLocationId(home?.id ?? locations.data.find((l) => l.is_active)?.id ?? locations.data[0].id);
    }
  }, [locations.data, locationId, profile]);

  const statuses: ShipmentStatus[] = tab === "to_pack" ? ["processing"] : tab === "shipped" ? ["shipped"] : ["delivered"];
  const queue = useQuery({ queryKey: ["queue", locationId, tab], queryFn: () => listShipmentQueue(locationId, statuses), enabled: !!locationId });

  const advance = async (id: string, status: ShipmentStatus) => {
    try {
      await updateShipment(id, status);
      toast.show(`Marked ${status}`);
      qc.invalidateQueries({ queryKey: ["queue"] });
    } catch (e) {
      toast.show(errMsg(e), true);
    }
  };

  return (
    <div>
      <PageHeader title="Shipments" subtitle="Paid shipments, by origin location." />
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Location">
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
              <ShipmentPill s={s.status} prefix={`Shipment ${s.sequence}`} />
            </div>
            <ul className="mt-2 text-sm">
              {s.order_items.map((i, k) => <li key={k}>• {i.product_name}: {i.yards} yds × {i.quantity}</li>)}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              {s.status === "processing" && <button className="btn-primary h-10 min-h-0 px-4 text-xs" onClick={() => advance(s.id, "shipped")}>Mark shipped</button>}
              {s.status === "shipped" && <button className="btn-primary h-10 min-h-0 px-4 text-xs" onClick={() => advance(s.id, "delivered")}>Mark delivered</button>}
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
      {toast.node}
    </div>
  );
}
