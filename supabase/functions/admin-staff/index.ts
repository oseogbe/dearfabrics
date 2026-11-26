// POST /functions/v1/admin-staff — OWNER ONLY staff management.
// Actions: list | create | update | remove
import { z } from "npm:zod@3";
import { createClient } from "npm:@supabase/supabase-js@2";
import { json, preflight, requireEnv } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list") }),
  z.object({
    action: z.literal("create"),
    email: z.string().trim().toLowerCase().email(),
    fullName: z.string().trim().min(1).max(100),
    role: z.enum(["owner", "staff"]),
    password: z.string().min(8).max(72),
    defaultLocationId: z.string().uuid().nullable().optional(),
  }),
  z.object({
    action: z.literal("update"),
    id: z.string().uuid(),
    role: z.enum(["owner", "staff"]).optional(),
    fullName: z.string().trim().min(1).max(100).optional(),
    defaultLocationId: z.string().uuid().nullable().optional(),
  }),
  z.object({ action: z.literal("remove"), id: z.string().uuid() }),
]);

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  // Identify the caller from their JWT.
  const authHeader = req.headers.get("Authorization") ?? "";
  const userClient = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: who } = await userClient.auth.getUser();
  if (!who?.user) return json(req, { error: "Not signed in" }, 401);

  const sb = serviceClient();
  const { data: me } = await sb.from("profiles").select("role").eq("id", who.user.id).maybeSingle();
  if (me?.role !== "owner") return json(req, { error: "Only the owner can manage staff." }, 403);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json(req, { error: "Invalid request", issues: parsed.error.issues }, 400);
  const body = parsed.data;

  switch (body.action) {
    case "list": {
      const { data, error } = await sb.from("profiles").select("*").order("created_at");
      if (error) return json(req, { error: error.message }, 500);
      return json(req, { staff: data });
    }
    case "create": {
      const { data: created, error } = await sb.auth.admin.createUser({
        email: body.email,
        password: body.password,
        email_confirm: true,
        user_metadata: { full_name: body.fullName },
      });
      if (error || !created.user) return json(req, { error: error?.message ?? "Could not create user" }, 400);
      const { error: pErr } = await sb.from("profiles").insert({
        id: created.user.id,
        email: body.email,
        full_name: body.fullName,
        role: body.role,
        default_location_id: body.defaultLocationId ?? null,
      });
      if (pErr) {
        await sb.auth.admin.deleteUser(created.user.id);
        return json(req, { error: pErr.message }, 400);
      }
      return json(req, { ok: true, id: created.user.id });
    }
    case "update": {
      const patch: Record<string, unknown> = {};
      if (body.role) patch.role = body.role;
      if (body.fullName) patch.full_name = body.fullName;
      if (body.defaultLocationId !== undefined) patch.default_location_id = body.defaultLocationId;
      const { error } = await sb.from("profiles").update(patch).eq("id", body.id);
      if (error) return json(req, { error: error.message.replace(/^LAST_OWNER: /, "") }, 400);
      return json(req, { ok: true });
    }
    case "remove": {
      if (body.id === who.user.id) return json(req, { error: "You can't remove yourself." }, 400);
      const { error: pErr } = await sb.from("profiles").delete().eq("id", body.id);
      if (pErr) return json(req, { error: pErr.message.replace(/^LAST_OWNER: /, "") }, 400);
      await sb.auth.admin.deleteUser(body.id);
      return json(req, { ok: true });
    }
  }
});
