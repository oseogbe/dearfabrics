// Confirm a payment: ALWAYS re-verify with Paystack's Verify Transaction before marking
// an order paid. Used by both the webhook and the order-status poll. mark_order_paid is
// idempotent, so the two racing each other (or duplicate webhooks) never double-deduct stock.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { verifyTransaction } from "./paystack.ts";
import { sendOrderEmails } from "./email.ts";

export type ConfirmOutcome = "paid" | "already_paid" | "not_successful" | "mismatch" | "not_found" | "error";

export async function confirmPayment(sb: SupabaseClient, reference: string): Promise<ConfirmOutcome> {
  const { data: order, error } = await sb
    .from("orders")
    .select("id, grand_total, currency, paid_at, paystack_reference")
    .eq("paystack_reference", reference)
    .maybeSingle();
  if (error) {
    console.error("order lookup failed", error);
    return "error";
  }
  if (!order) return "not_found";
  if (order.paid_at) return "already_paid";

  let verified;
  try {
    verified = await verifyTransaction(reference);
  } catch (e) {
    console.error("verify failed", e);
    return "error";
  }
  const tx = verified.data;
  if (tx.status !== "success") return "not_successful";
  if (tx.amount !== order.grand_total || tx.currency?.toUpperCase() !== "NGN" || tx.reference !== reference) {
    console.error("payment mismatch", { reference, amount: tx.amount, expected: order.grand_total, currency: tx.currency });
  }

  const { data: result, error: rpcError } = await sb.rpc("mark_order_paid", {
    p_order_id: order.id,
    p_reference: tx.reference,
    p_amount: tx.amount,
    p_currency: tx.currency ?? "",
    p_paid_at: tx.paid_at ?? new Date().toISOString(),
    p_channel: tx.channel,
  });
  if (rpcError) {
    console.error("mark_order_paid failed", rpcError);
    return "error";
  }
  const r = (result as { result: string }).result;
  if (r === "paid") {
    await sendOrderEmails(sb, order.id).catch((e) => console.error("email failed", e));
    return "paid";
  }
  if (r === "already_paid") return "already_paid";
  if (r === "amount_mismatch" || r === "reference_mismatch") return "mismatch";
  return "error";
}
