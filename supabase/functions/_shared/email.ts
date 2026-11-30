// Order emails via Resend (https://resend.com), rendered with React Email.
// Requires the Edge Function secrets RESEND_API_KEY and EMAIL_FROM (a sender on a domain verified
// in Resend, e.g. "Dear Fabrics <orders@dearfabrics.com>"). Without RESEND_API_KEY emails are
// skipped and logged, so checkout never fails because of email.
// New-order alerts go to settings.notification_emails (Admin → Settings).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { render } from "@react-email/components";
import { Resend } from "resend";
import { createElement } from "react";
import { OrderConfirmationEmail, type EmailOrder, type EmailStore } from "./emails/OrderConfirmation.tsx";

interface SettingsRow {
  store_name: string;
  whatsapp_number: string | null;
  instagram_url: string | null;
  contact_email: string | null;
  notification_emails: string[] | null;
}

async function renderEmail(order: EmailOrder, store: EmailStore, audience: "customer" | "staff") {
  const element = createElement(OrderConfirmationEmail, { order, store, audience });
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  return { html, text };
}

export async function sendOrderEmails(sb: SupabaseClient, orderId: string): Promise<void> {
  const [{ data: order }, { data: settings }] = await Promise.all([
    sb.rpc("order_public_json", { p_order_id: orderId }),
    sb.from("settings").select("store_name, whatsapp_number, instagram_url, contact_email, notification_emails").eq("id", 1).single(),
  ]);
  if (!order) return;
  const o = order as EmailOrder & { email: string };
  const s = settings as SettingsRow;
  const { data: contact } = await sb.from("orders").select("phone").eq("id", orderId).single();

  const store: EmailStore = {
    name: s?.store_name ?? "Dear Fabrics",
    siteUrl: (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, ""),
    whatsappNumber: s?.whatsapp_number ?? null,
    instagramUrl: s?.instagram_url ?? null,
    contactEmail: s?.contact_email ?? null,
  };

  const key = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("EMAIL_FROM") ?? `${store.name} <orders@dearfabrics.com>`;
  const staffTo = (s?.notification_emails ?? []).filter(Boolean);

  if (!key) {
    console.log(`[email skipped: RESEND_API_KEY not set] confirmation → ${o.email}; alert → ${staffTo.join(", ") || "(none)"}`);
    return;
  }
  const resend = new Resend(key);

  const customer = await renderEmail(o, store, "customer");
  const sent = await resend.emails.send({
    from,
    to: [o.email],
    replyTo: store.contactEmail ?? undefined,
    subject: `Your ${store.name} order ${o.order_number} is confirmed`,
    html: customer.html,
    text: customer.text,
    // Resend dedupes retries with the same key for 24h, so a webhook + poll race can't double-send.
    headers: { "X-Entity-Ref-ID": o.order_number },
  }, { idempotencyKey: `order-confirmation/${o.order_number}` });
  if (sent.error) console.error("Resend (customer) error", sent.error);

  if (staffTo.length) {
    const alert = await renderEmail({ ...o, phone: contact?.phone ?? undefined }, store, "staff");
    const r = await resend.emails.send({
      from,
      to: staffTo,
      subject: `New paid order ${o.order_number} · ${o.shipments.length} shipment${o.shipments.length === 1 ? "" : "s"}`,
      html: alert.html,
      text: alert.text,
    }, { idempotencyKey: `order-alert/${o.order_number}` });
    if (r.error) console.error("Resend (staff) error", r.error);
  }
}
