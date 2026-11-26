// Local Paystack stand-in for development and the Playwright e2e test.
// Implements the three things the app uses, with Paystack's request/response shapes:
//   POST /transaction/initialize   → authorization_url pointing at a local hosted "checkout" page
//   GET  /transaction/verify/:ref  → status/amount/currency of the transaction
//   webhook                        → charge.success POSTed to WEBHOOK_URL, signed with HMAC SHA512
// It is NOT used in production. With real test keys (sk_test_…), unset PAYSTACK_API_BASE
// and the Edge Functions talk to https://api.paystack.co instead.
//
// Usage: node scripts/mock-paystack.mjs
// Env: PORT (4010), PAYSTACK_SECRET_KEY, WEBHOOK_URL, PUBLIC_BASE (http://localhost:4010)
import { createHmac } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.PORT ?? 4010);
const SECRET = process.env.PAYSTACK_SECRET_KEY ?? "sk_test_mock_local_secret";
const WEBHOOK_URL = process.env.WEBHOOK_URL ?? "http://127.0.0.1:54321/functions/v1/paystack-webhook";
const PUBLIC_BASE = process.env.PUBLIC_BASE ?? `http://localhost:${PORT}`;

/** @type {Map<string, any>} */
const txs = new Map();

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};
const readBody = (req) =>
  new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => resolve(data));
  });
const authed = (req) => req.headers.authorization === `Bearer ${SECRET}`;

async function fireWebhook(tx) {
  const payload = JSON.stringify({
    event: "charge.success",
    data: { reference: tx.reference, amount: tx.amount, currency: "NGN", status: "success", paid_at: tx.paid_at, channel: "card", metadata: tx.metadata },
  });
  const signature = createHmac("sha512", SECRET).update(payload).digest("hex");
  try {
    const r = await fetch(WEBHOOK_URL, { method: "POST", headers: { "Content-Type": "application/json", "x-paystack-signature": signature }, body: payload });
    console.log(`[mock-paystack] webhook ${tx.reference} → ${r.status} ${await r.text()}`);
  } catch (e) {
    console.log(`[mock-paystack] webhook failed (order-status polling will still verify): ${e.message}`);
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url, PUBLIC_BASE);
  const parts = url.pathname.split("/").filter(Boolean);

  if (req.method === "POST" && url.pathname === "/transaction/initialize") {
    if (!authed(req)) return send(res, 401, { status: false, message: "Invalid key" });
    const body = JSON.parse(await readBody(req));
    if (!Number.isInteger(body.amount) || body.amount <= 0) return send(res, 400, { status: false, message: "Invalid amount" });
    const tx = { ...body, status: "abandoned", access_code: `ac_${Math.random().toString(36).slice(2, 12)}`, paid_at: null };
    txs.set(body.reference, tx);
    console.log(`[mock-paystack] initialize ${body.reference} ₦${body.amount / 100}`);
    return send(res, 200, {
      status: true,
      message: "Authorization URL created",
      data: { authorization_url: `${PUBLIC_BASE}/checkout/${encodeURIComponent(body.reference)}`, access_code: tx.access_code, reference: body.reference },
    });
  }

  if (req.method === "GET" && parts[0] === "transaction" && parts[1] === "verify") {
    if (!authed(req)) return send(res, 401, { status: false, message: "Invalid key" });
    const tx = txs.get(decodeURIComponent(parts[2] ?? ""));
    if (!tx) return send(res, 404, { status: false, message: "Transaction reference not found" });
    return send(res, 200, {
      status: true,
      message: "Verification successful",
      data: { status: tx.status, reference: tx.reference, amount: tx.amount, currency: "NGN", paid_at: tx.paid_at, channel: "card", metadata: tx.metadata },
    });
  }

  if (req.method === "GET" && parts[0] === "checkout") {
    const tx = txs.get(decodeURIComponent(parts[1] ?? ""));
    if (!tx) return send(res, 404, "Unknown transaction", { "Content-Type": "text/plain" });
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width"><title>Paystack (test mock)</title></head>
<body style="font-family:system-ui;max-width:420px;margin:60px auto;padding:0 16px">
<p style="background:#fff3cd;padding:8px 12px;border-radius:8px">TEST MODE · local Paystack mock</p>
<h1>Pay ₦${(tx.amount / 100).toLocaleString("en-NG")}</h1><p>${tx.email}</p>
<form method="post" action="/checkout/${encodeURIComponent(tx.reference)}/pay"><button id="pay-success" style="font-size:18px;padding:12px 24px">Pay (success)</button></form>
<form method="post" action="/checkout/${encodeURIComponent(tx.reference)}/cancel" style="margin-top:12px"><button id="pay-cancel">Cancel payment</button></form>
</body></html>`);
  }

  if (req.method === "POST" && parts[0] === "checkout" && (parts[2] === "pay" || parts[2] === "cancel")) {
    const tx = txs.get(decodeURIComponent(parts[1] ?? ""));
    if (!tx) return send(res, 404, "Unknown transaction", { "Content-Type": "text/plain" });
    if (parts[2] === "pay") {
      tx.status = "success";
      tx.paid_at = new Date().toISOString();
      await fireWebhook(tx);
    }
    const back = new URL(tx.callback_url);
    back.searchParams.set("reference", tx.reference);
    back.searchParams.set("trxref", tx.reference);
    res.writeHead(303, { Location: back.toString() });
    return res.end();
  }

  send(res, 404, { status: false, message: "Not found" });
}).listen(PORT, () => console.log(`[mock-paystack] listening on ${PUBLIC_BASE} (webhook → ${WEBHOOK_URL})`));
