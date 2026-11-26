// Order emails via Resend (https://resend.com) when RESEND_API_KEY is set.
// Without it, emails are skipped and logged.
// TODO(owner): set RESEND_API_KEY, EMAIL_FROM (a verified sender domain) and
// settings.notification_emails (who receives "new order" alerts).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { formatNaira } from "./domain/money.ts";

interface PublicOrder {
  id: string;
  order_number: string;
  customer_name: string;
  email: string;
  grand_total: number;
  delivery_total: number;
  items_subtotal: number;
  shipments: {
    sequence: number;
    location_name: string;
    delivery_estimate_text: string | null;
    delivery_fee: number;
    items: { product_name: string; yards: number; quantity: number; line_total: number }[];
  }[];
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function renderOrderEmail(o: PublicOrder, siteUrl: string): string {
  const n = o.shipments.length;
  const groups = o.shipments
    .map(
      (s) => `
      <h3 style="font:600 14px/1.4 Arial,sans-serif;margin:24px 0 8px">Shipment ${s.sequence} of ${n} · Ships from ${esc(s.location_name)}</h3>
      <p style="font:12px Arial,sans-serif;color:#666;margin:0 0 8px">${esc(s.delivery_estimate_text ?? "")}</p>
      <table width="100%" style="font:14px Arial,sans-serif;border-collapse:collapse">
        ${s.items
          .map(
            (i) => `<tr><td style="padding:4px 0">${esc(i.product_name)} · ${i.yards} yds × ${i.quantity}</td>
                    <td align="right">${formatNaira(i.line_total)}</td></tr>`,
          )
          .join("")}
        <tr><td style="padding:4px 0;color:#666">Delivery</td><td align="right" style="color:#666">${formatNaira(s.delivery_fee)}</td></tr>
      </table>`,
    )
    .join("");
  return `<!doctype html><html><body style="background:#FAF7F2;padding:24px">
  <div style="max-width:560px;margin:auto;background:#fff;border-radius:16px;padding:32px">
    <h1 style="font:700 24px Georgia,serif;margin:0">Dear Fabrics</h1>
    <p style="font:14px Arial,sans-serif">Thank you, ${esc(o.customer_name)}. Your payment was received.</p>
    <p style="font:14px Arial,sans-serif"><strong>Order ${esc(o.order_number)}</strong>${n > 1 ? ` will arrive as ${n} separate packages.` : ""}</p>
    ${groups}
    <hr style="border:none;border-top:1px solid #eee;margin:24px 0">
    <p style="font:14px Arial,sans-serif">Delivery (${n} shipment${n > 1 ? "s" : ""}): ${formatNaira(o.delivery_total)}<br>
    <strong>Total paid: ${formatNaira(o.grand_total)}</strong></p>
    <p style="font:14px Arial,sans-serif"><a href="${siteUrl}/track?order=${encodeURIComponent(o.order_number)}">Track your order</a></p>
  </div></body></html>`;
}

async function send(to: string[], subject: string, html: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || to.length === 0) {
    console.log(`[email skipped: RESEND_API_KEY not set] ${subject} → ${to.join(", ")}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: Deno.env.get("EMAIL_FROM") ?? "Dear Fabrics <orders@example.com>", to, subject, html }),
  });
  if (!res.ok) console.error("Resend error", res.status, await res.text());
}

export async function sendOrderEmails(sb: SupabaseClient, orderId: string) {
  const { data: order } = await sb.rpc("order_public_json", { p_order_id: orderId });
  if (!order) return;
  const o = order as PublicOrder;
  const siteUrl = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
  const html = renderOrderEmail(o, siteUrl);
  await send([o.email], `Your Dear Fabrics order ${o.order_number}`, html);
  const { data: settings } = await sb.from("settings").select("notification_emails").eq("id", 1).single();
  const staff = (settings?.notification_emails as string[] | undefined) ?? [];
  await send(staff, `New paid order ${o.order_number} · ${formatNaira(o.grand_total)}`, html);
}
