// POST /functions/v1/enhance-image — ADMIN ONLY. Background clean-up for product photos via Higgsfield.
//
// Actions:
//   status            → is enhancement available? (configured, credentials OK, credits not exhausted)
//   submit {image…}   → upload the photo to Higgsfield and queue ONE edit; returns jobId
//   result {jobId}    → poll; when done, returns the edited image (base64)
//
// The model is only asked to paint everything except the item in a flat key colour. The browser
// uses that purely as a mask and keeps the ORIGINAL pixels of the item (see src/lib/enhance.ts),
// so the fabric itself is never redrawn.
//
// Secrets (npx supabase secrets set …):
//   HIGGSFIELD_API_KEY_ID, HIGGSFIELD_API_KEY_SECRET  (console.higgsfield.ai → API keys)
//   HIGGSFIELD_EDIT_MODEL   optional, default alibaba/qwen-image-3/edit
//   HIGGSFIELD_API_BASE     optional, default https://api.higgsfield.ai (local tests point it at a mock)
// Higgsfield has no balance endpoint: a 403 on submit means "insufficient balance", which we record so
// the admin sees "credits exhausted" until a later job succeeds.
import { z } from "npm:zod@3";
import { createClient } from "npm:@supabase/supabase-js@2";
import { json, preflight, requireEnv } from "../_shared/http.ts";
import { allow, serviceClient } from "../_shared/supabase.ts";

const KEY_HEX = { green: "#00FF00", magenta: "#FF00FF", blue: "#0000FF" } as const;
const ASPECTS = ["1:1", "2:3", "3:2", "3:4", "4:3", "7:9", "9:7", "9:16", "16:9", "21:9"] as const;

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }),
  z.object({
    action: z.literal("submit"),
    /** JPEG, base64 (no data: prefix). The browser sends at most ~2048 px on the long side. */
    image: z.string().min(100).max(8_000_000),
    aspectRatio: z.enum(ASPECTS),
    keyColour: z.enum(["green", "magenta", "blue"]),
    /** Keep the table/stand the fabric rests on (it is not for sale, but removing it can leave fabric floating). */
    keepSupport: z.boolean().default(true),
  }),
  z.object({ action: z.literal("result"), jobId: z.string().uuid() }),
]);

const base = () => (Deno.env.get("HIGGSFIELD_API_BASE") ?? "https://api.higgsfield.ai").replace(/\/$/, "");
const model = () => (Deno.env.get("HIGGSFIELD_EDIT_MODEL") ?? "alibaba/qwen-image-3/edit").replace(/^\/|\/$/g, "");

function credentials(): string | null {
  const id = Deno.env.get("HIGGSFIELD_API_KEY_ID");
  const secret = Deno.env.get("HIGGSFIELD_API_KEY_SECRET");
  return id && secret ? `Key ${id}:${secret}` : null;
}

function prompt(key: keyof typeof KEY_HEX, keepSupport: boolean): string {
  const hex = KEY_HEX[key];
  return [
    `Background replacement only. Keep the fabric product exactly as it is: same position, size, shape, folds, pattern, colours, texture and sheen. Do not move, redraw, recolour, retouch, crop or resize it.`,
    keepSupport
      ? `Also keep anything the fabric is resting on or draped over (a table, stand or plinth) exactly as it is.`
      : `Remove everything that is not the fabric, including tables, stands, hangers and props.`,
    `Replace every other pixel (walls, floor, room, clutter, shadows on the background, and any existing ${key} border) with one flat, uniform, pure ${key} colour ${hex}. No gradient, no texture, no shadows, no reflections, no new objects, no text.`,
  ].join(" ");
}

type Status = { available: boolean; reason: "ok" | "not_configured" | "invalid_credentials" | "credits_exhausted" | "unreachable"; message: string };

async function status(sb: ReturnType<typeof serviceClient>): Promise<Status> {
  const auth = credentials();
  if (!auth) return { available: false, reason: "not_configured", message: "Enhancement isn't set up yet: add the Higgsfield API key to the server secrets." };
  // Cheap credential check: a status lookup for a request that can't exist. 401 = bad key; 404 = key OK.
  try {
    const r = await fetch(`${base()}/requests/00000000-0000-4000-8000-000000000000/status`, { headers: { Authorization: auth } });
    if (r.status === 401 || r.status === 403) {
      return { available: false, reason: "invalid_credentials", message: "Enhancement unavailable: the Higgsfield API key was rejected. Check the key in the server secrets." };
    }
  } catch {
    return { available: false, reason: "unreachable", message: "Enhancement unavailable: Higgsfield can't be reached right now. Try again shortly." };
  }
  const { data: last } = await sb
    .from("ai_enhance_jobs")
    .select("status, created_at")
    .in("status", ["completed", "insufficient_balance"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last?.status === "insufficient_balance") {
    return { available: false, reason: "credits_exhausted", message: "Enhancement unavailable: Higgsfield credits are exhausted. Top up at console.higgsfield.ai, then try again." };
  }
  return { available: true, reason: "ok", message: "AI enhancement is available. Each clean-up uses Higgsfield credit." };
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function errorDetail(r: Response): Promise<string> {
  const text = await r.text().catch(() => "");
  try {
    const j = JSON.parse(text);
    return typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail ?? j).slice(0, 300);
  } catch {
    return text.slice(0, 300);
  }
}

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  // Admins only (owner or staff).
  const userClient = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
  const { data: who } = await userClient.auth.getUser();
  if (!who?.user) return json(req, { error: "Not signed in" }, 401);
  const sb = serviceClient();
  const { data: me } = await sb.from("profiles").select("id, role").eq("id", who.user.id).maybeSingle();
  if (!me) return json(req, { error: "Admins only." }, 403);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json(req, { error: "Invalid request" }, 400);
  const body = parsed.data;

  if (body.action === "status") return json(req, await status(sb));

  const auth = credentials();
  if (!auth) return json(req, { error: "Enhancement isn't set up yet.", reason: "not_configured" }, 503);

  if (body.action === "submit") {
    if (!(await allow(sb, `enhance:${me.id}`, 3600, 30))) return json(req, { error: "That's a lot of enhancements in an hour. Please wait a little and try again." }, 429);

    const { data: job, error: jErr } = await sb.from("ai_enhance_jobs").insert({ created_by: me.id }).select("id").single();
    if (jErr || !job) return json(req, { error: "Couldn't start the job." }, 500);
    const fail = async (status: string, error: string, http = 502, reason?: string) => {
      await sb.from("ai_enhance_jobs").update({ status, error }).eq("id", job.id);
      return json(req, { error, reason }, http);
    };

    try {
      // 1. Upload the photo to Higgsfield storage (works even when our own storage isn't public, e.g. locally).
      const up = await fetch(`${base()}/files/generate-upload-url`, {
        method: "POST",
        headers: { Authorization: auth, "Content-Type": "application/json" },
        body: JSON.stringify({ content_type: "image/jpeg" }),
      });
      if (up.status === 401) return fail("error", "The Higgsfield API key was rejected.", 502, "invalid_credentials");
      if (up.status === 403) return fail("insufficient_balance", "Higgsfield credits are exhausted. Top up at console.higgsfield.ai.", 402, "credits_exhausted");
      if (!up.ok) return fail("error", `Upload to Higgsfield failed (${up.status}): ${await errorDetail(up)}`);
      const { upload_url, public_url, upload_headers } = await up.json();
      const put = await fetch(upload_url, { method: "PUT", headers: upload_headers ?? { "Content-Type": "image/jpeg" }, body: b64ToBytes(body.image) });
      if (!put.ok) return fail("error", `Upload to Higgsfield failed (${put.status}).`);

      // 2. Queue the edit.
      const sub = await fetch(`${base()}/${model()}`, {
        method: "POST",
        headers: { Authorization: auth, "Content-Type": "application/json", "Idempotency-Key": job.id },
        body: JSON.stringify({
          prompt: prompt(body.keyColour, body.keepSupport),
          image_urls: [public_url],
          resolution: "2k",
          aspect_ratio: body.aspectRatio,
        }),
      });
      if (sub.status === 401) return fail("error", "The Higgsfield API key was rejected.", 502, "invalid_credentials");
      if (sub.status === 403) return fail("insufficient_balance", "Higgsfield credits are exhausted. Top up at console.higgsfield.ai.", 402, "credits_exhausted");
      if (sub.status === 429) return fail("error", "Higgsfield is busy. Try again in a minute.", 429);
      if (!sub.ok) return fail("error", `Higgsfield refused the job (${sub.status}): ${await errorDetail(sub)}`);
      const queued = await sub.json();
      await sb.from("ai_enhance_jobs").update({ request_id: queued.request_id }).eq("id", job.id);
      return json(req, { jobId: job.id });
    } catch (e) {
      console.error("enhance submit failed", e);
      return fail("error", "Couldn't reach Higgsfield. Try again shortly.", 502, "unreachable");
    }
  }

  // result
  const { data: job } = await sb.from("ai_enhance_jobs").select("id, request_id, status, created_by").eq("id", body.jobId).maybeSingle();
  if (!job || !job.request_id) return json(req, { error: "Job not found" }, 404);
  if (job.status !== "submitted") return json(req, { state: "failed", error: "This job has already finished." });

  const r = await fetch(`${base()}/requests/${job.request_id}/status`, { headers: { Authorization: auth } });
  if (!r.ok) return json(req, { state: "pending" }); // transient: keep polling
  const s = await r.json();
  if (s.status === "queued" || s.status === "in_progress") return json(req, { state: "pending" });
  if (s.status !== "completed" || !s.images?.[0]?.url) {
    const error = s.status === "nsfw" ? "Higgsfield's safety filter blocked this photo." : `The enhancement failed${s.error ? `: ${s.error}` : "."}`;
    await sb.from("ai_enhance_jobs").update({ status: s.status === "nsfw" ? "rejected" : "failed", error }).eq("id", job.id);
    return json(req, { state: "failed", error });
  }
  const img = await fetch(s.images[0].url);
  if (!img.ok) return json(req, { state: "pending" });
  const bytes = new Uint8Array(await img.arrayBuffer());
  await sb.from("ai_enhance_jobs").update({ status: "completed" }).eq("id", job.id);
  return json(req, { state: "done", image: bytesToB64(bytes), contentType: img.headers.get("content-type") ?? "image/png" });
});
