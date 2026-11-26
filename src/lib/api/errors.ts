import type { PostgrestError } from "@supabase/postgrest-js";

export class ApiError extends Error {
  code?: string;
  status?: number;
  constructor(message: string, opts: { code?: string; status?: number } = {}) {
    super(message);
    this.name = "ApiError";
    this.code = opts.code;
    this.status = opts.status;
  }
}

const FRIENDLY: Record<string, string> = {
  LAST_ACTIVE_LOCATION: "At least one active location must always exist.",
  LOCATION_IN_USE: "This location still has active products or unfulfilled shipments.",
  LAST_OWNER: "The store must keep at least one owner.",
  ORDER_NOT_PAID: "Only paid orders can be fulfilled.",
  ALREADY_DELIVERED: "Delivered shipments can't be cancelled.",
  REFUND_TOO_LARGE: "Refunds can't exceed the amount paid.",
  FORBIDDEN: "You don't have permission to do that.",
  TARGET_INACTIVE: "Choose an active location.",
};

/** Turn a Postgres/PostgREST error into a readable message. */
export function toApiError(err: PostgrestError | Error | { message: string; code?: string }): ApiError {
  const raw = err.message ?? "Something went wrong";
  const code = "code" in err ? (err.code as string | undefined) : undefined;
  if (code === "23503") {
    return new ApiError("This record is still referenced by products or orders, so it can't be deleted. Deactivate it instead.", { code });
  }
  if (code === "23505") return new ApiError("That name or slug is already taken.", { code });
  const prefix = raw.split(":")[0]?.trim();
  if (prefix && FRIENDLY[prefix]) {
    const detail = raw.slice(prefix.length + 1).trim();
    return new ApiError(detail || FRIENDLY[prefix], { code: prefix });
  }
  return new ApiError(raw, { code });
}

export function unwrap<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) throw toApiError(res.error);
  return res.data as T;
}
