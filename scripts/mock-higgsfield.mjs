// LOCAL DEVELOPMENT ONLY: a stand-in for the Higgsfield API, so "Enhance" can be tried without credits.
//
//   npm run higgsfield:mock        (listens on http://localhost:4020)
//
// Then in supabase/functions/.env:
//   HIGGSFIELD_API_KEY_ID=mock
//   HIGGSFIELD_API_KEY_SECRET=mock
//   HIGGSFIELD_API_BASE=http://host.docker.internal:4020
// and restart `npm run functions:serve`.
//
// It implements the calls enhance-image makes: generate-upload-url → PUT → submit edit → poll status → download.
// Instead of AI it does a crude background key: pixels close to the photo's border colour (or already the
// key colour) are painted the requested key colour. Good enough to exercise the real browser pipeline.
//
// MOCK_HIGGSFIELD_MODE=no_credits   → submit returns 403 (to see the "credits exhausted" notice)
// MOCK_HIGGSFIELD_MODE=bad_key      → every call returns 401
import http from "node:http";
import { randomUUID } from "node:crypto";
// Playwright (a dev dependency for e2e tests) bundles PNG/JPEG codecs; no extra install needed.
import utils from "playwright-core/lib/utilsBundle";

const { PNG, jpegjs } = utils;
const PORT = Number(process.env.PORT ?? 4020);
const PUBLIC_BASE = process.env.PUBLIC_BASE ?? `http://host.docker.internal:${PORT}`;
const MODE = process.env.MOCK_HIGGSFIELD_MODE ?? "";

const uploads = new Map(); // id → Buffer
const requests = new Map(); // request id → { png: Buffer }
const KEYS = { "#00FF00": [0, 255, 0], "#FF00FF": [255, 0, 255], "#0000FF": [0, 0, 255] };

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};
const readBody = (req) => new Promise((resolve) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => resolve(Buffer.concat(c))); });
const authed = (req) => MODE !== "bad_key" && /^Key [^:]+:.+/.test(req.headers.authorization ?? "");

function keyBackground(jpeg, key) {
  const { width, height, data } = jpegjs.decode(jpeg, { useTArray: true });
  // Border colour = median of the outermost pixels that aren't already the key colour.
  const isKey = (i) => Math.hypot(data[i] - key[0], data[i + 1] - key[1], data[i + 2] - key[2]) < 60;
  const border = [];
  for (let x = 0; x < width; x += 4) for (const y of [0, height - 1]) border.push((y * width + x) * 4);
  for (let y = 0; y < height; y += 4) for (const x of [0, width - 1]) border.push((y * width + x) * 4);
  const ring = border.filter((i) => !isKey(i));
  // Look a little inside if the border is all padding.
  const inner = ring.length ? ring : (() => { const out = []; const m = Math.floor(Math.min(width, height) * 0.08); for (let x = m; x < width - m; x += 4) out.push((m * width + x) * 4); return out; })();
  const med = [0, 1, 2].map((c) => inner.map((i) => data[i + c]).sort((a, b) => a - b)[Math.floor(inner.length / 2)] ?? 255);
  const png = new PNG({ width, height });
  for (let i = 0; i < data.length; i += 4) {
    const bg = isKey(i) || Math.hypot(data[i] - med[0], data[i + 1] - med[1], data[i + 2] - med[2]) < 48;
    png.data[i] = bg ? key[0] : data[i];
    png.data[i + 1] = bg ? key[1] : data[i + 1];
    png.data[i + 2] = bg ? key[2] : data[i + 2];
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const parts = url.pathname.split("/").filter(Boolean);

    // Public file URLs (no auth, like a CDN).
    if (req.method === "PUT" && parts[0] === "upload") {
      uploads.set(parts[1], await readBody(req));
      return send(res, 200, {});
    }
    if (req.method === "GET" && parts[0] === "out") {
      const r = requests.get(parts[1]?.replace(/\.png$/, ""));
      if (!r) return send(res, 404, { detail: "Not found" });
      res.writeHead(200, { "Content-Type": "image/png" });
      return res.end(r.png);
    }

    if (!authed(req)) return send(res, 401, { detail: "Invalid credentials" });

    if (req.method === "POST" && url.pathname === "/files/generate-upload-url") {
      const id = randomUUID();
      return send(res, 200, { upload_url: `${PUBLIC_BASE}/upload/${id}`, public_url: `${PUBLIC_BASE}/files/${id}`, content_type: "image/jpeg", upload_headers: { "Content-Type": "image/jpeg" } });
    }
    if (req.method === "GET" && parts[0] === "requests" && parts[2] === "status") {
      const r = requests.get(parts[1]);
      if (!r) return send(res, 404, { detail: "Request not found" });
      return send(res, 200, { status: "completed", request_id: parts[1], images: [{ url: `${PUBLIC_BASE}/out/${parts[1]}.png` }] });
    }
    if (req.method === "POST") {
      // Any other POST is a model submission, e.g. /alibaba/qwen-image-3/edit
      if (MODE === "no_credits") return send(res, 403, { detail: "Insufficient balance" });
      const body = JSON.parse((await readBody(req)).toString() || "{}");
      const id = body.image_urls?.[0]?.split("/").pop();
      const src = uploads.get(id);
      if (!src) return send(res, 422, { detail: "image_urls[0] was not uploaded" });
      const hex = Object.keys(KEYS).find((k) => body.prompt?.includes(k)) ?? "#00FF00";
      const requestId = randomUUID();
      try {
        requests.set(requestId, { png: keyBackground(src, KEYS[hex]) });
      } catch (e) {
        return send(res, 422, { detail: `Could not decode image: ${e.message}` });
      }
      console.log(`[mock-higgsfield] ${url.pathname} key ${hex} → ${requestId}`);
      return send(res, 200, { status: "queued", request_id: requestId, status_url: `${PUBLIC_BASE}/requests/${requestId}/status` });
    }
    send(res, 404, { detail: "Not found" });
  })
  .listen(PORT, () => console.log(`[mock-higgsfield] listening on http://localhost:${PORT} (public base ${PUBLIC_BASE})${MODE ? ` mode=${MODE}` : ""}`));
