# Dear Fabrics — build plan

## Folder structure

```
/
├─ index.html, vite.config.ts, tailwind.config.ts, tsconfig*.json, eslint.config.js
├─ public/                    favicon/app icons, robots.txt, sitemap.xml, images/<section>/*.webp
├─ src/
│  ├─ main.tsx, App.tsx        router (storefront eager, /admin/* lazy)
│  ├─ lib/
│  │  ├─ supabase.ts           browser client (anon key only)
│  │  ├─ api/                  thin data layer — the only place that talks to Supabase
│  │  ├─ images.ts             browser resize/compress to WebP (admin uploads)
│  │  └─ seo.tsx, format.ts, nigeria.ts
│  ├─ store/cart.ts            Zustand + persisted localStorage (try/catch storage)
│  ├─ components/              brand/ (Logo, Sunburst, Arch, Spinner), ui/, layout/, product/, cart/, campaign/
│  ├─ pages/                   storefront pages
│  └─ admin/                   AdminApp, layout, pages/, components/
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/              schema, RLS, pricing view, order/payment RPCs, admin RPCs, storage
│  ├─ seed.sql                 locations (Abuja/Lagos/Kano), categories, products, campaigns
│  └─ functions/
│     ├─ _shared/domain/       PURE TypeScript (yardage, pricing, delivery, campaigns, shipments)
│     │                        — imported by BOTH the Vite app (@domain alias) and Deno functions
│     ├─ _shared/              supabase admin client, cors, paystack, http helpers
│     ├─ create-order/         validate → reprice from DB → group shipments → insert (1 tx) → Paystack init
│     ├─ paystack-webhook/     HMAC SHA512 verify → Verify Transaction → mark paid + deduct stock (idempotent)
│     ├─ order-status/         public poll for the callback page (verifies with Paystack if still pending)
│     └─ admin-staff/          owner-only staff management (uses auth admin API)
├─ tests/                      Vitest unit + component tests, SQL integration tests (local DB)
├─ e2e/                        Playwright happy path
├─ scripts/                    sitemap generation, create-admin, mock Paystack for e2e
├─ docs/image-style.md, IMAGES.md, README.md
```

## Route map

| Path | Page |
| --- | --- |
| `/` | Home |
| `/shop`, `/shop/:categorySlug` | Shop grid (URL-synced filters) |
| `/product/:slug` | Product |
| `/cart` | Cart page (drawer available everywhere) |
| `/checkout` | Checkout |
| `/order/:orderId` | Confirmation + Paystack callback (polls status) |
| `/track` | Order tracking (order number + email/phone) |
| `/sale/:slug` | Campaign landing |
| `/about`, `/contact`, `/delivery-returns`, `/faq`, `/privacy`, `/terms` | Static |
| `/admin/login` | Admin sign-in |
| `/admin` | Dashboard |
| `/admin/products`, `/admin/products/new`, `/admin/products/:id` | Products |
| `/admin/categories` | Categories |
| `/admin/orders`, `/admin/orders/:id`, `/admin/shipments` | Orders + per-location shipment queues |
| `/admin/reports` | Sales & reports (CSV) |
| `/admin/campaigns`, `/admin/campaigns/new`, `/admin/campaigns/:id` | Campaigns |
| `/admin/customers` | Derived customer list |
| `/admin/settings` | Owner only: store, delivery fee, locations, staff, Paystack mode |

## Key design decisions

- **Money** is integer kobo everywhere.
- **Yardage rules** are data on `categories` (`allowed_yardages`, `pricing_unit_yards`) with a CHECK constraint; a trigger on
  `order_items` re-validates yardage, and `create-order` validates with the shared pure functions.
- **Campaign price resolution** lives in one Postgres view, `product_effective_prices`. The storefront reads it; `create-order`
  reads it at order-creation time. A pure TS mirror (`resolveCampaign`) powers the admin live preview and tests.
- **Payment** is only marked by service-role code (`mark_order_paid` RPC, EXECUTE revoked from anon/authenticated).
- **Stock**: available = `stock_yards − yards reserved by unexpired pending orders`; product rows are locked during
  order creation; stock is deducted when paid. Stale pending orders expire after `settings.pending_order_ttl_minutes`.
- **Locations** are rows, never enums. FK `ON DELETE RESTRICT`; triggers block deactivating a location with active
  products/unfulfilled shipments and removing the last active location.
- **Admin writes on orders** go through SECURITY DEFINER RPCs that check the role and write the timeline atomically.
