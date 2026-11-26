import type { Order, OrderItem, Shipment } from "@/lib/types";
import { yardageOptionLabel } from "@domain/yardage.ts";

/** Opens a print-ready packing slip for ONE shipment (no prices: it goes in the parcel). */
export function printPackingSlip(order: Order, shipment: Shipment, items: OrderItem[], totalShipments: number) {
  const esc = (s: string | null | undefined) => (s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const rows = items
    .map((i) => `<tr><td>${esc(i.product_name)}</td><td>${esc(yardageOptionLabel({ pricingUnitYards: i.pricing_unit_yards }, i.yards))}</td><td style="text-align:center">${i.quantity}</td><td style="text-align:right">${i.yards * i.quantity} yds</td><td style="width:40px;border:1px solid #999"></td></tr>`)
    .join("");
  const html = `<!doctype html><html><head><title>Packing slip ${esc(order.order_number)}-${shipment.sequence}</title>
<style>body{font:14px/1.5 system-ui,sans-serif;margin:32px;color:#0a0a0a}h1{font:700 26px Georgia,serif;margin:0}
table{width:100%;border-collapse:collapse;margin-top:16px}th,td{padding:8px;border-bottom:1px solid #ddd;text-align:left}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:20px}.muted{color:#5f5a53}
@media print{button{display:none}}</style></head><body>
<button onclick="window.print()" style="float:right;padding:8px 16px">Print</button>
<img src="${window.location.origin}/brand/logo.png" alt="Dear Fabrics" style="height:48px">
<h1 style="margin-top:12px">Packing slip</h1>
<p class="muted">Order <strong>${esc(order.order_number)}</strong> · Shipment ${shipment.sequence} of ${totalShipments} · Ships from <strong>${esc(shipment.location_name)}</strong></p>
<div class="grid"><div><strong>Deliver to</strong><br>${esc(order.customer_name)}<br>${esc(order.address_street)}<br>${esc(order.address_city)}, ${esc(order.address_state)}${order.address_landmark ? `<br>Landmark: ${esc(order.address_landmark)}` : ""}<br>${esc(order.phone)}</div>
<div><strong>Note</strong><br>${esc(order.customer_note) || "—"}${shipment.tracking_note ? `<br><strong>Tracking</strong><br>${esc(shipment.tracking_note)}` : ""}</div></div>
<table><thead><tr><th>Fabric</th><th>Length</th><th style="text-align:center">Qty</th><th style="text-align:right">Total cut</th><th>✓</th></tr></thead><tbody>${rows}</tbody></table>
${totalShipments > 1 ? `<p class="muted" style="margin-top:16px">This order arrives in ${totalShipments} separate packages.</p>` : ""}
<p class="muted" style="margin-top:32px">Thank you for shopping with Dear Fabrics.</p>
<script>setTimeout(()=>window.print(),300)</script></body></html>`;
  const w = window.open("", "_blank", "width=800,height=900");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}
