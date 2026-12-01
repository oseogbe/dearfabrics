// Order emails via Resend (https://resend.com), rendered with React Email.
// Requires the Edge Function secrets RESEND_API_KEY and EMAIL_FROM (a sender on a domain verified
// in Resend, e.g. "Dear Fabrics <orders@dearfabrics.com>"). Without RESEND_API_KEY emails are
// skipped and logged, so checkout never fails because of email.
// LOCAL TESTING: set MAILPIT_URL (see supabase/functions/.env.example) and every email goes to the
// local Mailpit inbox (http://localhost:54324) through its send API instead of Resend.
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

interface OutgoingEmail {
  from: string;
  to: string[];
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
}

/** "Dear Fabrics <orders@dearfabrics.com>" → { Name, Email } */
function parseAddress(addr: string): { Email: string; Name?: string } {
  const m = addr.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { Name: m[1].replace(/^"|"$/g, "") || undefined, Email: m[2] } : { Email: addr.trim() };
}

async function sendViaMailpit(baseUrl: string, e: OutgoingEmail): Promise<void> {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      From: parseAddress(e.from),
      To: e.to.map(parseAddress),
      ReplyTo: e.replyTo ? [parseAddress(e.replyTo)] : undefined,
      Subject: e.subject,
      HTML: e.html,
      Text: e.text,
      Tags: [e.idempotencyKey.split("/")[0]],
    }),
  });
  if (!res.ok) console.error(`Mailpit error ${res.status}`, await res.text());
}

async function sendViaResend(resend: Resend, e: OutgoingEmail): Promise<void> {
  const r = await resend.emails.send(
    { from: e.from, to: e.to, replyTo: e.replyTo, subject: e.subject, html: e.html, text: e.text },
    // Resend dedupes retries with the same key for 24h, so a webhook + poll race can't double-send.
    { idempotencyKey: e.idempotencyKey },
  );
  if (r.error) console.error(`Resend error (${e.idempotencyKey})`, r.error);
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

  const from = Deno.env.get("EMAIL_FROM") ?? `${store.name} <orders@dearfabrics.com>`;
  const staffTo = (s?.notification_emails ?? []).filter(Boolean);

  const mailpitUrl = Deno.env.get("MAILPIT_URL");
  const key = Deno.env.get("RESEND_API_KEY");
  let send: (e: OutgoingEmail) => Promise<void>;
  if (mailpitUrl) {
    send = (e) => sendViaMailpit(mailpitUrl, e);
  } else if (key) {
    const resend = new Resend(key);
    send = (e) => sendViaResend(resend, e);
  } else {
    console.log(`[email skipped: RESEND_API_KEY not set] confirmation → ${o.email}; alert → ${staffTo.join(", ") || "(none)"}`);
    return;
  }

  const customer = await renderEmail(o, store, "customer");
  await send({
    from,
    to: [o.email],
    replyTo: store.contactEmail ?? undefined,
    subject: `Your ${store.name} order ${o.order_number} is confirmed`,
    ...customer,
    idempotencyKey: `order-confirmation/${o.order_number}`,
  });

  if (staffTo.length) {
    const alert = await renderEmail({ ...o, phone: contact?.phone ?? undefined }, store, "staff");
    await send({
      from,
      to: staffTo,
      subject: `New paid order ${o.order_number} · ${o.shipments.length} shipment${o.shipments.length === 1 ? "" : "s"}`,
      ...alert,
      idempotencyKey: `order-alert/${o.order_number}`,
    });
  }
}
