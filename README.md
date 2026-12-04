# Dear Fabrics: online store + admin

A mobile-first fabric store (lace, Ankara, chiffon, linen, men's fabrics) with yardage-based
pricing, per-location shipments, time-limited campaigns, Paystack payments and an admin back-office.

- **Front end:** Vite + React 18 + TypeScript + Tailwind, React Router, TanStack Query, Zustand, react-hook-form + zod.
- **Back end:** Supabase (Postgres + RLS, Auth, Storage, Edge Functions).
- **Payments:** Paystack (server-side initialise + HMAC-verified webhook + Verify Transaction).

```
src/                       storefront (/) and admin (/admin/*, lazy-loaded)
src/lib/api/               the ONLY layer that talks to Supabase (swap providers here)
supabase/migrations/       schema, RLS, pricing view, order/payment + admin functions
supabase/seed.sql          demo data (3 locations, 5 categories, 20 products, 2 campaigns)
supabase/functions/        create-order · paystack-webhook · order-status · admin-staff · enhance-image
supabase/functions/_shared/domain/   pure TS rules shared by browser AND server (yardage, pricing, delivery, campaigns)
tests/                     Vitest unit/component tests; tests/db = integration tests against local Postgres
e2e/                       Playwright happy path
docs/                      PLAN.md (architecture), image-style.md (imagery spec)
IMAGES.md                  every image, its source, and whether it's a placeholder
```

---

## 1. Local setup

Prerequisites: Node 20+, Docker Desktop (running), Git.

```bash
npm install
npm run db:start              # Postgres, Auth, Storage, Edge runtime; applies migrations + seed
cp .env.example .env.local    # fill VITE_SUPABASE_ANON_KEY from `npx supabase status`
cp supabase/functions/.env.example supabase/functions/.env
npm run paystack:mock         # (terminal 2) local Paystack stand-in, see §5
npm run functions:serve       # (terminal 3) Edge Functions
npm run dev                   # (terminal 4) http://localhost:5173
```

Stop the local stack with `npm run db:stop` (data is kept in Docker volumes). `db:start` also
turns off the Supabase CLI's default `unless-stopped` restart policy, so the stack never starts
on boot. Don't use Docker Desktop's Stop button on the `dearfabrics` group: the CLI's containers
aren't real Compose services, so that button just spins.

Create the first **owner** account (once):

```bash
SUPABASE_SERVICE_ROLE_KEY=<service_role key from `npx supabase status`> \
  node scripts/create-admin.mjs you@yourstore.ng 'a-strong-password' owner "Your Name"
```

Then sign in at `/admin/login`. Add staff from **Admin → Settings → Staff & roles**.
(Public sign-up is disabled in `supabase/config.toml`, so only the owner can create admin accounts.)

> **Windows note:** run npm scripts from a terminal whose working directory starts with an
> upper-case `C:\` (normal terminals do). If a tool launches with a lower-case `c:\` path, Vite and
> Vitest can load React twice ("Invalid hook call").

### Checks

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # Vitest unit + component tests
npm run test:db     # integration tests against the local Supabase Postgres
npm run e2e         # Playwright happy path (needs the local stack + mock or test keys running)
npm run build       # production build + sitemap
```

---

## 2. Environment variables

**Front end** (`.env.local`, or your host's settings; only PUBLIC values):

| Variable | Example | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `https://xyz.supabase.co` | Project URL |
| `VITE_SUPABASE_ANON_KEY` | `eyJ…` | anon/publishable key (protected by RLS) |
| `VITE_PAYSTACK_PUBLIC_KEY` | `pk_test_…` / `pk_live_…` | Public key only; also drives the admin "test/live" badge |
| `VITE_SITE_URL` | `https://dearfabrics.com` | Canonical URLs, sitemap, WhatsApp links |

**Edge Functions** (Supabase secrets; NEVER in the front end):

| Variable | Notes |
| --- | --- |
| `PAYSTACK_SECRET_KEY` | `sk_test_…` or `sk_live_…` |
| `SITE_URL` | Where Paystack sends customers back (`/order/:id`) |
| `ALLOWED_ORIGINS` | Comma-separated site origins for CORS (e.g. `https://dearfabrics.com`) |
| `RESEND_API_KEY` | Resend API key for order emails (see §4b). Without it, emails are skipped and logged |
| `EMAIL_FROM` | `Dear Fabrics <orders@dearfabrics.com>` (must be on a domain verified in Resend) |
| `PAYSTACK_API_BASE` | **Local dev only:** points at the Paystack mock. Leave unset in production |
| `HIGGSFIELD_API_KEY_ID` / `HIGGSFIELD_API_KEY_SECRET` | Optional: AI photo enhancement (see §5 *Enhance product photos*). Without them the Enhance tool still corrects colour, but can't clean backgrounds |
| `HIGGSFIELD_EDIT_MODEL` | Optional, default `alibaba/qwen-image-3/edit` |
| `HIGGSFIELD_API_BASE` | **Local dev only:** points at the Higgsfield mock. Leave unset in production |

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically.

---

## 3. Deploying

### Supabase (hosted)

1. Create a project at supabase.com (region close to Nigeria, e.g. `eu-west`). Note the
   **project ref**, **URL**, **anon key** and **service role key** (Settings → API).
2. Link and push the schema:
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push                     # applies supabase/migrations/*
   ```
3. Seed (optional demo data): open SQL Editor → paste `supabase/seed.sql` → Run.
   For a real launch you'll probably skip the demo products but keep the locations/categories part.
4. Auth: Authentication → Providers → Email: **disable "Allow new users to sign up"**.
   Authentication → URL Configuration: set Site URL to your domain and add `https://<domain>/admin/login`.
5. Secrets + functions:
   ```bash
   npx supabase secrets set PAYSTACK_SECRET_KEY=sk_test_xxx SITE_URL=https://<domain> ALLOWED_ORIGINS=https://<domain>
   npx supabase secrets set RESEND_API_KEY=re_xxx "EMAIL_FROM=Dear Fabrics <orders@dearfabrics.com>"
   npx supabase functions deploy create-order --no-verify-jwt
   npx supabase functions deploy order-status --no-verify-jwt
   npx supabase functions deploy paystack-webhook --no-verify-jwt
   npx supabase functions deploy admin-staff --no-verify-jwt
   npx supabase functions deploy enhance-image --no-verify-jwt
   ```
   (`--no-verify-jwt`: these functions authenticate themselves; the webhook uses Paystack's signature.)
6. Create the owner: `SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=… node scripts/create-admin.mjs …`
7. Optional: schedule the stale-order sweep (reservations already stop counting at expiry; this just tidies statuses):
   Database → Extensions → enable `pg_cron`, then
   `select cron.schedule('expire-orders', '*/10 * * * *', 'select public.expire_stale_orders()');`

> **Free tier note:** free Supabase projects **pause after a period of inactivity** (about a week
> with no traffic) and must be restored from the dashboard. Upgrade to the **Pro plan** once the store
> has real customers so it never pauses, and to get daily backups.

### Front end (Vercel or Netlify)

- Build command: `npm run build` · Output directory: `dist`
- Set the four `VITE_*` variables (Production + Preview).
- SPA fallback so deep links work:
  - **Vercel**: `vercel.json` is included (rewrites everything to `/index.html`).
  - **Netlify**: `public/_redirects` is included (`/* /index.html 200`).
- `npm run build` also writes `dist/sitemap.xml` (static pages + every active product, category and
  live campaign, read with the anon key at build time). Re-deploy (or schedule a daily build hook)
  to refresh it.

---

## 4. Paystack

### Flow

1. Checkout calls **`create-order`** with product ids, yardages, quantities and the address. Nothing else.
2. The function re-prices everything from the database (`product_effective_prices`, including
   campaigns), validates yardage + stock, groups lines into shipments (one per origin location),
   adds the delivery fee per shipment, creates the order (`pending_payment`) in ONE transaction,
   then calls Paystack **Initialize Transaction** and returns the `authorization_url`.
3. The customer pays on Paystack's page and returns to `/order/:id`. That page **polls
   `order-status`**, which asks Paystack (Verify Transaction) if the order is still pending.
4. **`paystack-webhook`** verifies `x-paystack-signature` (HMAC SHA512), handles `charge.success`,
   calls Verify Transaction, checks status/amount/currency, then `mark_order_paid` marks it paid and
   deducts stock in one transaction. It is idempotent: duplicate webhooks do nothing.

### Set the webhook URL

Paystack Dashboard → **Settings → API Keys & Webhooks** → Webhook URL:

```
https://<project-ref>.supabase.co/functions/v1/paystack-webhook
```

Set it for both Test and Live modes.

### Test mode → live

1. Develop with **test keys** (`pk_test_…` in the site, `sk_test_…` in the function secrets).
   Paystack test cards: <https://paystack.com/docs/payments/test-payments>.
2. To go live: complete Paystack business verification, then
   - site: `VITE_PAYSTACK_PUBLIC_KEY=pk_live_…` → redeploy
   - server: `npx supabase secrets set PAYSTACK_SECRET_KEY=sk_live_…`
   - confirm the **Live** webhook URL in Paystack.
   The admin sidebar shows **TEST mode** / **LIVE**.

### Local development without Paystack keys

`npm run paystack:mock` runs `scripts/mock-paystack.mjs`, a stand-in that implements Initialize,
Verify, a hosted "Pay (success)" page and a **signed** `charge.success` webhook. The local
`supabase/functions/.env` points `PAYSTACK_API_BASE` at it. To use real Paystack test mode locally,
put your `sk_test_…` key in that file and delete `PAYSTACK_API_BASE`. (Webhooks can't reach
localhost; the `/order/:id` page still confirms payment through `order-status` → Verify.)

### Refunds

Refunds are made in the Paystack dashboard. Record them in **Admin → Orders → (order) → Record
refund**, or while cancelling a shipment/order (stock is restocked after confirmation).

### Unpaid orders

Unpaid orders hold their yards for `settings.pending_order_ttl_minutes` (default 30, editable in
Settings), then expire. If a customer pays after expiry, the order is revived; if the stock is gone
by then, it is flagged **Stock shortfall** in admin so you can contact or refund the customer.

### 4b. Order emails (Resend + React Email)

When a payment is confirmed, the customer gets an order confirmation email, and every address in
**Settings → Store → New-order notification emails** gets a "new paid order" alert. Both use one React Email
template, `supabase/functions/_shared/emails/OrderConfirmation.tsx`, adapted from React Email's **05-Studio**
order-confirmation design. It shows each shipment with its delivery time, the VAT line, the delivery address and
your Instagram/WhatsApp/email links.

Set up (once):
1. Create a Resend account at <https://resend.com>.
2. **Domains → Add domain → `dearfabrics.com`**, then add the DNS records Resend shows (SPF, DKIM, and optionally
   DMARC) at your domain registrar. Wait until the domain shows *Verified*.
3. **API Keys → Create API key** (permission: *Sending access*, domain: dearfabrics.com).
4. Add the secrets to Supabase and redeploy the two functions that send email:
   ```bash
   npx supabase secrets set RESEND_API_KEY=re_xxx "EMAIL_FROM=Dear Fabrics <orders@dearfabrics.com>"
   npx supabase functions deploy paystack-webhook --no-verify-jwt
   npx supabase functions deploy order-status --no-verify-jwt
   ```
Replies go to the store's contact email (`hi@dearfabrics.com`). Sends are idempotent per order, so a webhook and
a status poll racing each other can't send twice. If Resend is down or not configured, the order still completes and
the error is logged.

**Test real sends locally with Mailpit.** The local Supabase stack already runs Mailpit (inbox at
<http://localhost:54324>). With `MAILPIT_URL=http://supabase_inbucket_dearfabrics:8025` in
`supabase/functions/.env`, every order email goes to that inbox through Mailpit's send API instead of Resend, so
no Resend key is needed. Restart `npm run functions:serve` after changing the file, place an order, pay, and both
emails (customer confirmation and the staff alert, if Settings has notification emails) appear in Mailpit. Never
set `MAILPIT_URL` in production secrets: it takes priority over Resend.

Edit the design with the live preview: run `npm run dev` (the preview loads the logo and product images from
http://localhost:5173) and `npm run email:dev`, then open <http://localhost:3001>. The template
uses inline styles, so the same file renders in the browser preview, in tests, and in the Deno Edge Functions
(`paystack-webhook/deno.json` and `order-status/deno.json` pin React 19 + React Email for Deno).

---

## 5. Running the store

### Change yardage rules

Admin → **Categories** → edit a category:
- **Allowed yardages**, e.g. `3, 4, 5, 6` (per-yard fabrics) or `6, 12` (Ankara).
- **Pricing unit (yards)**: `1` = priced per yard; `6` = priced per 6-yard piece.
Every allowed yardage must be a multiple of the pricing unit (enforced in the form AND by a database
constraint). Changes apply immediately to the storefront, the product form labels ("Price per yard"
/ "Price per 6-yard piece") and checkout. Product stock must also be a multiple of the unit.

### Change the delivery fee or delivery times

Delivery times shown to customers come from **Settings → Store → Delivery time: same city / elsewhere**
(launch values: **1–2 days** and **3–8 days**). A shipment counts as "same city" when the customer's state
matches the state the item ships from (e.g. an Ikeja, Lagos State address and the Lagos store). The city/LGA they
type isn't used. Before checkout, product pages and the cart show both ("1–2 days within Lagos, 3–8 days
elsewhere"); at checkout each shipment shows its own estimate, which is saved on the order and printed in the
confirmation email.

Delivery fee: Admin → **Settings → Store → Delivery fee per shipment**. It's charged once per shipment (per
origin location). All fee logic goes through `calculateShipmentFee()` in
`supabase/functions/_shared/domain/delivery.ts`, which is the place to add distance-based pricing later
(see the TODO there; customer addresses are already stored as state / city-LGA / street, and
locations have optional coordinates).

### Add, rename or remove a location (city)

Admin → **Settings → Locations**:
- **Add city:** name, state and optional coordinates. Set the state carefully: it decides which customers get
  the same-city delivery time. The city appears
  immediately in the product form, the shop's "Ships from" filter, the Shipments queues, the
  dashboard and reports.
- **Rename:** updates everywhere. Past orders keep the name they had at purchase.
- **Deactivate** (the normal way to remove): blocked while the city has active products or unfulfilled
  paid shipments. The dialog shows the counts and lets you **move products to another city** or
  archive them. History is kept.
- **Delete:** only for a city that has never been used by a product or an order (enforced by foreign keys).
- At least one location must stay active.
- All staff see every order and every location's shipments. **Admin → Shipments** opens on *All locations*;
  the city chips filter the queue.

### Run a campaign

Admin → **Campaigns → New campaign**:
- Dates/times are in **Africa/Lagos** time. Status (scheduled → live → ended) is automatic.
- Discount: **percent**, or **₦ off per pricing unit** (per yard, or per 6-yard Ankara piece).
- Scope: whole store, chosen categories, or chosen products, with optional excluded products.
- **Priority** decides overlaps: no stacking; the highest priority wins, then the bigger discount.
- The live preview lists every affected product with before/after prices.
- The live campaign with the highest priority gets the home-page banner + countdown and an automatic
  landing page at `/sale/<slug>`. Use **Duplicate** to reuse a campaign, **End now** to stop early.
- Prices are resolved in one place, the `product_effective_prices` view. An order gets the campaign
  price that is valid **when the order is created**, and that price is locked into the order.

### Replace images

- **Product photos:** Admin → Products → (product) → **Photos → Add photos**. Each upload is cropped to
  4:5 in a crop dialog, auto-oriented, resized to 400/800/1600 px WebP in the browser and stored in
  Supabase Storage. Drag to reorder, ★ to choose the cover, add alt text. Then **delete the
  "Placeholder" images**: every demo product photo is a generated placeholder (see `IMAGES.md`).
- **Category tile/banner:** Admin → Categories → edit → choose images (resized to 1:1 / 16:9).
- **Campaign banners:** in the campaign form (16:9 desktop + 4:5 mobile).
- **Home hero slides, "Our story" and About photos:** Admin → **Homepage** (see below). No redeploy needed.
- The Open Graph share image (`public/images/og/`) is still a static file: replace it and redeploy.

### Homepage

Admin → **Homepage** (any admin):
- **Hero slides:** add, edit, reorder (arrows), hide/show (eye) or delete. Each slide has an image, a small line
  above the headline, a two-line headline, a sentence, a button (text + link) and an optional second button.
  Links are a page on this site (`/shop/lace`) or a full `https://` address.
- Choosing a slide image opens two crops of the same photo: **21:9** for computers and tablets (keep the subject
  on the right; the text sits on the left) and **4:3** for phones. *Use a different phone image* replaces only the
  phone crop. Images are resized in the browser (1280/1920/2560 and 800/1200 px WebP) and stored in Supabase Storage.
- While a campaign is live, its name is added as a second button on the first visible slide.
- **Story & About photos:** the home page's "Our story" photo (4:5) and close-up (1:1), and the About page photo (4:5).
  Replace one by choosing a photo and cropping it; edit the alt text in place.
- If every slide is hidden, the home page starts at the campaign banner / category showcase.
- The launch slides and photos are the files in `public/images/hero` and `public/images/about` (migration 9 points
  to them). Replacing one in the admin never deletes those files.

### Enhance product photos (AI background clean-up)

Admin → Products → (product) → Photos: **✨** on a photo enhances a copy of it, and **Enhance…** in the crop
step enhances a new upload. The owner's rule is built into the tool: AI may only clean up or replace the
**background**; it must never redraw the fabric or anything sold.

- **Clean up the background** (AI, Higgsfield credit): the model is asked to paint everything except the fabric
  in a flat key colour. The browser uses that only as a *mask* and builds the result from **your photo's own
  pixels** on a plain off-white backdrop; the AI's pixels are thrown away. If the AI moved or reshaped the fabric,
  or found no fabric, the result is refused. Option: keep the table/stand the fabric rests on.
- **White balance & exposure** (free, in the browser): a gentle, capped correction measured from the background,
  never from the fabric, plus Warmth/Brightness sliders.
- **Fit the whole photo in 4:5** (free): extends the plain backdrop instead of cropping.
- Before/after side by side; **Approve** adds a new photo marked *Enhanced* (the original stays until you delete
  it); **Discard** changes nothing. Check the colour against the real fabric before approving.
- The dialog shows whether AI is available: *AI enhancement is available*, or *Enhancement unavailable* with the
  reason (not set up, key rejected, credits exhausted, Higgsfield unreachable). Higgsfield has no balance API, so
  "credits exhausted" is shown after a job is refused for insufficient balance, until a later job succeeds.

Set up (once):
1. Create an API key at <https://console.higgsfield.ai> (API keys) and add funds there. API usage is billed from
   that pay-as-you-go balance, separately from a Higgsfield web subscription.
2. `npx supabase secrets set HIGGSFIELD_API_KEY_ID=… HIGGSFIELD_API_KEY_SECRET=…`
3. `npx supabase functions deploy enhance-image --no-verify-jwt`

Try it locally without credits: `npm run higgsfield:mock`, then in `supabase/functions/.env` set
`HIGGSFIELD_API_KEY_ID=mock`, `HIGGSFIELD_API_KEY_SECRET=mock`, `HIGGSFIELD_API_BASE=http://host.docker.internal:4020`
and restart `npm run functions:serve`. The mock keys out the background by colour instead of AI, so it works
best on photos with a plain background. `MOCK_HIGGSFIELD_MODE=no_credits` shows the "credits exhausted" notice.

### Contact details, WhatsApp, socials

Admin → Settings → Store (WhatsApp number in international format, e.g. `2347025789859`).
Current values: WhatsApp +234 702 578 9859, Instagram `instagram.com/dearfabricsng`, email `hi@dearfabrics.com`.

### VAT

Orders show a **VAT (7.5%)** line, charged on goods only (delivery is not taxed) and rounded to the nearest kobo. Change the rate in
**Settings → Store → VAT rate (%)**; it applies to new orders only (each order keeps the rate it was placed at).
The server recomputes VAT in `create-order` and the database re-checks it (`create_order_tx`), exactly like
prices and delivery. Reports → **VAT collected** gives the total for any date range, and the orders CSV has a VAT column.

### Policies

Delivery & returns, Privacy (NDPA 2023) and Terms are drafts in `src/pages/StaticPages.tsx`. They read the
delivery fee, delivery times, VAT rate and contact email from Settings, so they stay in sync automatically.

---

## 6. Security model (summary)

- RLS is on for every table. The public can read only active products/categories, active locations
  and **live** campaigns; nobody but admins can read orders or customer data.
- Orders are created and marked paid only by service-role code (`create_order_tx`, `mark_order_paid`:
  EXECUTE revoked from `anon`/`authenticated`). Admin order changes go through role-checked RPCs.
- All money and stock logic runs on the server; zod validates every Edge Function input;
  `create-order` is rate-limited per IP (15 per 10 minutes).
- Only the Paystack **public** key is in the browser bundle.
- `/admin` is `noindex` and disallowed in `robots.txt`.
