// Writes dist/sitemap.xml (and an absolute Sitemap line in dist/robots.txt) after `vite build`.
// Includes static pages plus every active category, product and live campaign, read with the
// public anon key (RLS limits it to public data). Falls back to static pages if unreachable.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

function loadEnv() {
  const env = { ...process.env };
  for (const f of [".env", ".env.local", ".env.production", ".env.production.local"]) {
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && env[m[1]] === undefined) env[m[1]] = m[2];
    }
  }
  return env;
}

const env = loadEnv();
const site = (env.VITE_SITE_URL || "http://localhost:5173").replace(/\/$/, "");
const urls = ["/", "/shop", "/about", "/contact", "/delivery-returns", "/faq", "/track", "/privacy", "/terms"].map((p) => ({ loc: p }));

async function rest(path) {
  const res = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

try {
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) throw new Error("Supabase env not set");
  const [cats, products, campaigns] = await Promise.all([
    rest("categories?select=slug,updated_at&is_active=eq.true"),
    rest("storefront_products?select=slug,created_at&status=eq.active"),
    rest("campaigns?select=slug,updated_at"),
  ]);
  cats.forEach((c) => urls.push({ loc: `/shop/${c.slug}`, lastmod: c.updated_at }));
  products.forEach((p) => urls.push({ loc: `/product/${p.slug}`, lastmod: p.created_at }));
  campaigns.forEach((c) => urls.push({ loc: `/sale/${c.slug}`, lastmod: c.updated_at }));
} catch (e) {
  console.warn(`[sitemap] dynamic URLs skipped: ${e.message}`);
}

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${site}${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod.slice(0, 10)}</lastmod>` : ""}</url>`).join("\n")}
</urlset>
`;
if (existsSync("dist")) {
  writeFileSync("dist/sitemap.xml", xml);
  const robots = existsSync("dist/robots.txt") ? readFileSync("dist/robots.txt", "utf8") : "";
  writeFileSync("dist/robots.txt", robots.replace(/^Sitemap:.*$/m, `Sitemap: ${site}/sitemap.xml`));
  console.log(`[sitemap] ${urls.length} URLs → dist/sitemap.xml`);
} else {
  console.warn("[sitemap] dist/ not found; run vite build first");
}
