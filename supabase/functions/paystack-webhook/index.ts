// POST /functions/v1/paystack-webhook
// Set this URL as the webhook in Paystack Dashboard → Settings → API Keys & Webhooks.
// 1. Verify x-paystack-signature (HMAC SHA512 of the raw body, secret key).
// 2. On charge.success, call Verify Transaction and check status, amount and currency.
// 3. mark_order_paid marks the order paid + deducts stock in ONE transaction, idempotently.
import { isValidSignature } from "../_shared/paystack.ts";
import { confirmPayment } from "../_shared/payments.ts";
import { serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const raw = await req.text();
  if (!(await isValidSignature(raw, req.headers.get("x-paystack-signature")))) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event: { event?: string; data?: { reference?: string } };
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("Bad payload", { status: 400 });
  }

  if (event.event !== "charge.success" || !event.data?.reference) {
    return new Response("ignored", { status: 200 });
  }

  const outcome = await confirmPayment(serviceClient(), event.data.reference);
  console.log(`webhook charge.success ${event.data.reference}: ${outcome}`);
  // Return 5xx only for transient errors so Paystack retries; everything else is final.
  return new Response(outcome, { status: outcome === "error" ? 500 : 200 });
});
