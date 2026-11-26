// Full supabase-js client: used by the ADMIN only (auth sessions, storage uploads, RPCs as the
// signed-in user). The storefront uses the lighter src/lib/publicClient.ts.
import { createClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl } from "./config";

export { isSupabaseConfigured, paystackMode, paystackPublicKey, siteUrl } from "./config";

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: "df-admin-auth" },
});
