// Minimal Paystack client. The SECRET key only ever lives in Edge Function secrets.
import { requireEnv } from "./http.ts";

const API_BASE = () => (Deno.env.get("PAYSTACK_API_BASE") ?? "https://api.paystack.co").replace(/\/$/, "");

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${requireEnv("PAYSTACK_SECRET_KEY")}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.status === false) {
    throw new Error(`Paystack ${path} failed (${res.status}): ${body.message ?? "unknown error"}`);
  }
  return body as T;
}

export interface InitializeResult {
  status: boolean;
  data: { authorization_url: string; access_code: string; reference: string };
}

export function initializeTransaction(input: {
  email: string;
  amount: number; // kobo
  reference: string;
  callback_url: string;
  metadata: Record<string, unknown>;
}): Promise<InitializeResult> {
  return call<InitializeResult>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({ ...input, currency: "NGN" }),
  });
}

export interface VerifyResult {
  status: boolean;
  data: {
    status: string; // "success" | "failed" | "abandoned" | ...
    reference: string;
    amount: number; // kobo
    currency: string;
    paid_at: string | null;
    channel: string | null;
    metadata?: { order_id?: string } | null;
  };
}

export function verifyTransaction(reference: string): Promise<VerifyResult> {
  return call<VerifyResult>(`/transaction/verify/${encodeURIComponent(reference)}`);
}

/** Verify the x-paystack-signature header: HMAC SHA512 of the raw body with the secret key. */
export async function isValidSignature(rawBody: string, signature: string | null): Promise<boolean> {
  if (!signature) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(requireEnv("PAYSTACK_SECRET_KEY")),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody)));
  const expected = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  return timingSafeEqual(expected, signature.toLowerCase());
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
