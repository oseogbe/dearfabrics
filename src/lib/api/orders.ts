import { FunctionsHttpError } from "@supabase/functions-js";
import { db, functions } from "../publicClient";
import { ApiError, unwrap } from "./errors";
import type { PublicOrder } from "../types";

export interface CreateOrderInput {
  customer: { name: string; email: string; phone: string };
  address: { state: string; city: string; street: string; landmark?: string };
  note?: string;
  items: { productId: string; yards: number; quantity: number }[];
}

export interface CreateOrderResult {
  orderId: string;
  orderNumber: string;
  reference: string;
  accessCode: string;
  authorizationUrl: string;
  grandTotal: number;
  expiresAt: string;
}

async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await functions.invoke(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = await error.context.json().catch(() => ({}));
      throw new ApiError(payload.error ?? "Something went wrong. Please try again.", {
        status: error.context.status,
        code: payload.code,
      });
    }
    throw new ApiError("We couldn't reach the store. Check your connection and try again.");
  }
  return data as T;
}

export function createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
  return invoke<CreateOrderResult>("create-order", { ...input });
}

export async function getOrderStatus(orderId: string, verify = true): Promise<PublicOrder> {
  const res = await invoke<{ order: PublicOrder }>("order-status", { orderId, verify });
  return res.order;
}

export async function trackOrder(orderNumber: string, contact: string): Promise<PublicOrder | null> {
  return unwrap(await db.rpc("track_order", { p_order_number: orderNumber, p_contact: contact })) as PublicOrder | null;
}
