// Lightweight client for the STOREFRONT: PostgREST + Edge Functions only (no auth/realtime/storage),
// which keeps the customer bundle small. The admin uses the full supabase-js client (src/lib/supabase.ts).
import { FunctionsClient } from "@supabase/functions-js";
import { PostgrestClient } from "@supabase/postgrest-js";
import { supabaseAnonKey, supabaseUrl } from "./config";

const headers = { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}` };

export const db = new PostgrestClient(`${supabaseUrl}/rest/v1`, { headers });
export const functions = new FunctionsClient(`${supabaseUrl}/functions/v1`, { headers });
