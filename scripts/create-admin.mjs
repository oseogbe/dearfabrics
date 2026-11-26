// Create (or promote) an admin user. Run once to bootstrap the OWNER account; after that
// the owner adds staff from Admin → Settings → Staff.
//
//   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/create-admin.mjs owner@store.ng 'StrongPassw0rd' owner "Full Name"
//
// The service role key is a SECRET: run this from your machine, never ship it to the browser.
import { createClient } from "@supabase/supabase-js";

const [email, password, role = "owner", fullName = "Store Owner"] = process.argv.slice(2);
const url = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!email || !password || !key) {
  console.error("Usage: SUPABASE_SERVICE_ROLE_KEY=… node scripts/create-admin.mjs <email> <password> [owner|staff] [full name]");
  process.exit(1);
}
if (!["owner", "staff"].includes(role)) {
  console.error("role must be owner or staff");
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false } });
let userId;
const { data: created, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
if (error) {
  if (!/already/i.test(error.message)) throw error;
  const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000 });
  userId = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
  if (!userId) throw error;
  await sb.auth.admin.updateUserById(userId, { password });
} else {
  userId = created.user.id;
}
const { error: pErr } = await sb.from("profiles").upsert({ id: userId, email: email.toLowerCase(), full_name: fullName, role });
if (pErr) throw pErr;
console.log(`✓ ${email} is now ${role}`);
