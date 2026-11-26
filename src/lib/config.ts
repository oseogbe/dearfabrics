// Public runtime config (safe for the browser). No secrets here: only the Supabase URL + anon
// key (protected by RLS) and the Paystack PUBLIC key.
export const supabaseUrl = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "http://localhost:54321").replace(/\/$/, "");
export const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "public-anon-key";
export const isSupabaseConfigured = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);

export const paystackPublicKey = (import.meta.env.VITE_PAYSTACK_PUBLIC_KEY as string | undefined) ?? "";
export const paystackMode: "test" | "live" | "unset" = paystackPublicKey.startsWith("pk_live_")
  ? "live"
  : paystackPublicKey.startsWith("pk_test_")
    ? "test"
    : "unset";

export const siteUrl = ((import.meta.env.VITE_SITE_URL as string | undefined) ?? window.location.origin).replace(/\/$/, "");
