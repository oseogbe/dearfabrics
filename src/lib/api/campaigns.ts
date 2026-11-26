import { db } from "../publicClient";
import { unwrap } from "./errors";
import type { Campaign } from "../types";

/** Live campaigns only (RLS hides scheduled/ended/disabled ones from the public). */
export async function listLiveCampaigns(): Promise<Campaign[]> {
  return unwrap(
    await db
      .from("campaigns")
      .select("*")
      .order("priority", { ascending: false })
      .order("ends_at", { ascending: true }),
  ) as Campaign[];
}

export async function getLiveCampaign(slug: string): Promise<Campaign | null> {
  return unwrap(await db.from("campaigns").select("*").eq("slug", slug).maybeSingle()) as Campaign | null;
}
