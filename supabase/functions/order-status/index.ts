// POST /functions/v1/order-status  { orderId }
// Polled by the order confirmation / Paystack callback page. The client never decides
// whether it paid: if the order is still pending we ask Paystack (Verify Transaction).
import { z } from "npm:zod@3";
import { clientIp, json, preflight, sha256Hex } from "../_shared/http.ts";
import { allow, serviceClient } from "../_shared/supabase.ts";
import { confirmPayment } from "../_shared/payments.ts";

const Body = z.object({ orderId: z.string().uuid(), verify: z.boolean().optional().default(true) });

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const sb = serviceClient();
  const ipKey = await sha256Hex(clientIp(req));
  if (!(await allow(sb, `order-status:${ipKey}`, 600, 300))) {
    return json(req, { error: "Too many requests" }, 429);
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json(req, { error: "Invalid request" }, 400);

  const { data: order } = await sb
    .from("orders")
    .select("id, payment_status, paystack_reference, paid_at")
    .eq("id", parsed.data.orderId)
    .maybeSingle();
  if (!order) return json(req, { error: "Order not found" }, 404);

  if (!order.paid_at && order.paystack_reference && parsed.data.verify) {
    await confirmPayment(sb, order.paystack_reference);
  }
  await sb.rpc("expire_stale_orders");

  const { data } = await sb.rpc("order_public_json", { p_order_id: order.id });
  return json(req, { order: data });
});
