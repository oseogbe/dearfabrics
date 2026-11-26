-- ════════════════════════════════════════════════════════════════════════════
-- Dear Fabrics — core schema
-- Money: integer kobo. Lengths: integer yards. Times: timestamptz (UTC).
-- Locations are ROWS (never enums) so the owner can add/rename/deactivate cities.
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;

create type public.user_role as enum ('owner', 'staff');
create type public.product_status as enum ('draft', 'active', 'archived');
create type public.payment_status as enum ('pending_payment', 'paid', 'cancelled', 'refunded');
create type public.shipment_status as enum ('processing', 'shipped', 'delivered', 'cancelled');
create type public.discount_type as enum ('percent', 'fixed');
create type public.campaign_scope as enum ('all', 'categories', 'products');

-- ── helpers ─────────────────────────────────────────────────────────────────
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Every allowed yardage must be a positive whole multiple of the pricing unit.
create or replace function public.yardages_valid(yardages int[], unit int) returns boolean
language sql immutable as $$
  select unit >= 1
     and coalesce(array_length(yardages, 1), 0) >= 1
     and coalesce((select bool_and(y > 0 and y % unit = 0) from unnest(yardages) y), false)
     and (select count(distinct y) = count(*) from unnest(yardages) y)
$$;

-- ── profiles (admin users) ──────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  role public.user_role not null default 'staff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- ── locations ───────────────────────────────────────────────────────────────
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  state text not null,
  lat numeric(9, 6),
  lng numeric(9, 6),
  delivery_estimate_text text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger locations_touch before update on public.locations for each row execute function public.touch_updated_at();

-- ── categories ──────────────────────────────────────────────────────────────
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  banner_image_url text,
  tile_image_url text,
  allowed_yardages int[] not null default '{3,4,5,6}',
  pricing_unit_yards int not null default 1,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_yardage_rule check (public.yardages_valid(allowed_yardages, pricing_unit_yards))
);
create trigger categories_touch before update on public.categories for each row execute function public.touch_updated_at();

-- ── products ────────────────────────────────────────────────────────────────
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category_id uuid not null references public.categories (id) on delete restrict,
  location_id uuid not null references public.locations (id) on delete restrict,
  description text,
  material text,
  width text,
  care text,
  origin text,
  colours text[] not null default '{}',
  -- Price per pricing unit of the category: per yard, or per 6-yard piece for Ankara.
  unit_price int not null check (unit_price >= 0),
  stock_yards int not null default 0 check (stock_yards >= 0),
  low_stock_threshold int not null default 10 check (low_stock_threshold >= 0),
  featured boolean not null default false,
  status public.product_status not null default 'draft',
  -- How the item is sold. Launch is fabric only ('yard'); 'piece' is reserved so
  -- per-piece items (e.g. jewelry) can be added later without a schema rewrite.
  sell_by text not null default 'yard' check (sell_by in ('yard', 'piece')),
  sold_yards int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_category_idx on public.products (category_id);
create index products_location_idx on public.products (location_id);
create index products_status_idx on public.products (status);
create trigger products_touch before update on public.products for each row execute function public.touch_updated_at();

-- Stock must be sellable in whole pricing units (Ankara: multiple of 6).
create or replace function public.products_check_stock_unit() returns trigger
language plpgsql as $$
declare unit int;
begin
  select pricing_unit_yards into unit from public.categories where id = new.category_id;
  if new.stock_yards % unit <> 0 then
    raise exception 'Stock for this category must be a multiple of % yards (got %).', unit, new.stock_yards
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger products_stock_unit before insert or update of stock_yards, category_id on public.products
  for each row execute function public.products_check_stock_unit();

-- A product can only be created/activated in an active location.
create or replace function public.products_check_location_active() returns trigger
language plpgsql as $$
begin
  if new.status = 'active' and not exists (select 1 from public.locations where id = new.location_id and is_active) then
    raise exception 'Location is inactive. Choose an active location for an active product.'
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger products_location_active before insert or update of location_id, status on public.products
  for each row execute function public.products_check_location_active();

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  -- Largest variant URL; `variants` maps width → URL (e.g. {"400": "...", "800": "...", "1600": "..."}).
  url text not null,
  variants jsonb not null default '{}',
  storage_path text,
  alt text,
  width int,
  height int,
  sort_order int not null default 0,
  is_cover boolean not null default false,
  is_placeholder boolean not null default false,
  created_at timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);
create unique index product_images_one_cover on public.product_images (product_id) where is_cover;

-- ── campaigns ───────────────────────────────────────────────────────────────
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  discount_type public.discount_type not null,
  -- percent: 1–100; fixed: kobo off per pricing unit (per yard / per 6-yard piece)
  discount_value int not null check (discount_value > 0),
  scope public.campaign_scope not null default 'all',
  priority int not null default 0,
  is_active boolean not null default true,
  banner_image_url text,
  headline text,
  cta_label text,
  cta_link text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaigns_window check (ends_at > starts_at),
  constraint campaigns_percent_range check (discount_type <> 'percent' or discount_value between 1 and 100)
);
create trigger campaigns_touch before update on public.campaigns for each row execute function public.touch_updated_at();

create table public.campaign_products (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  primary key (campaign_id, product_id)
);
create table public.campaign_categories (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  primary key (campaign_id, category_id)
);
create table public.campaign_excluded_products (
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  primary key (campaign_id, product_id)
);

-- ── settings (single row) ───────────────────────────────────────────────────
create table public.settings (
  id int primary key default 1 check (id = 1),
  store_name text not null default 'Dear Fabrics',
  tagline text default '…fabrics And Jewelry Brand',
  contact_email text,
  contact_phone text,
  whatsapp_number text, -- international format without +, e.g. 2348012345678
  instagram_url text,
  facebook_url text,
  tiktok_url text,
  base_delivery_fee int not null default 500000 check (base_delivery_fee >= 0), -- kobo (₦5,000)
  pending_order_ttl_minutes int not null default 30 check (pending_order_ttl_minutes between 5 and 1440),
  notification_emails text[] not null default '{}',
  updated_at timestamptz not null default now()
);
create trigger settings_touch before update on public.settings for each row execute function public.touch_updated_at();
insert into public.settings (id) values (1);

-- ── orders ──────────────────────────────────────────────────────────────────
create sequence public.order_number_seq start 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_name text not null,
  email text not null,
  phone text not null,
  address_state text not null,
  address_city text not null, -- city / LGA
  address_street text not null,
  address_landmark text,
  customer_note text,
  items_subtotal int not null check (items_subtotal >= 0), -- after campaign discounts
  discount_total int not null default 0 check (discount_total >= 0),
  delivery_total int not null check (delivery_total >= 0), -- sum of shipment fees
  grand_total int not null check (grand_total >= 0),
  currency text not null default 'NGN',
  payment_status public.payment_status not null default 'pending_payment',
  paystack_reference text unique,
  paystack_access_code text,
  paid_at timestamptz,
  paid_amount int,
  expires_at timestamptz not null,
  cancelled_at timestamptz,
  cancel_reason text,
  refunded_amount int not null default 0 check (refunded_amount >= 0),
  stock_shortfall boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_total_matches check (grand_total = items_subtotal + delivery_total)
);
create index orders_created_idx on public.orders (created_at desc);
create index orders_status_idx on public.orders (payment_status);
create index orders_email_idx on public.orders (lower(email));
create index orders_phone_idx on public.orders (phone);
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  sequence int not null,
  location_id uuid not null references public.locations (id) on delete restrict,
  location_name text not null, -- snapshot at purchase time
  delivery_estimate_text text, -- snapshot
  delivery_fee int not null check (delivery_fee >= 0),
  items_subtotal int not null default 0,
  status public.shipment_status not null default 'processing',
  tracking_note text,
  shipped_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, location_id),
  unique (order_id, sequence)
);
create index shipments_location_idx on public.shipments (location_id, status);
create trigger shipments_touch before update on public.shipments for each row execute function public.touch_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  location_id uuid not null references public.locations (id) on delete restrict,
  -- snapshots at purchase time
  product_name text not null,
  product_slug text not null,
  category_name text not null,
  image_url text,
  location_name text not null,
  yards int not null check (yards > 0),
  quantity int not null check (quantity > 0),
  unit_price int not null check (unit_price >= 0),
  pricing_unit_yards int not null check (pricing_unit_yards >= 1),
  discount_per_unit int not null default 0 check (discount_per_unit >= 0),
  campaign_id uuid references public.campaigns (id) on delete set null,
  campaign_name text,
  line_total int not null check (line_total >= 0),
  restocked boolean not null default false,
  created_at timestamptz not null default now(),
  constraint order_items_whole_units check (yards % pricing_unit_yards = 0),
  constraint order_items_line_math check (
    line_total = greatest(unit_price - discount_per_unit, 0) * (yards / pricing_unit_yards) * quantity
  )
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);
create index order_items_campaign_idx on public.order_items (campaign_id);

-- Backstop for create-order: the yardage must be allowed by the product's category
-- at the moment the line is written. Never trust the client.
create or replace function public.order_items_check_yardage() returns trigger
language plpgsql as $$
declare cat record;
begin
  select c.allowed_yardages, c.pricing_unit_yards into cat
  from public.products p join public.categories c on c.id = p.category_id
  where p.id = new.product_id;
  if not (new.yards = any (cat.allowed_yardages)) or new.pricing_unit_yards <> cat.pricing_unit_yards then
    raise exception 'Yardage % is not allowed for this product (allowed: %).', new.yards, cat.allowed_yardages
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger order_items_yardage before insert on public.order_items
  for each row execute function public.order_items_check_yardage();

create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  shipment_id uuid references public.shipments (id) on delete cascade,
  type text not null check (type in ('created', 'payment', 'status', 'note', 'internal_note', 'tracking', 'refund', 'cancel', 'system')),
  message text not null,
  is_internal boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);

-- ── newsletter ──────────────────────────────────────────────────────────────
create table public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  created_at timestamptz not null default now()
);
create unique index newsletter_email_unique on public.newsletter_subscribers (lower(email));

-- ── rate limiting (service role only) ───────────────────────────────────────
create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key, window_start)
);
