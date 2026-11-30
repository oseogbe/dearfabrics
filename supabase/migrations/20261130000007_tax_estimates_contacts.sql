-- ════════════════════════════════════════════════════════════════════════════
-- Owner updates (Nov 2026):
--   * 7.5% VAT line on orders (rate in settings, snapshotted per order)
--   * delivery estimates: same city as the customer vs elsewhere (settings, not per location)
--   * real contact details
--   * staff no longer have a home location (everyone sees every order/queue)
-- ════════════════════════════════════════════════════════════════════════════

-- ── settings ────────────────────────────────────────────────────────────────
alter table public.settings
  add column tax_rate_bps int not null default 750 check (tax_rate_bps between 0 and 5000), -- 750 = 7.5%
  add column delivery_estimate_same_city text not null default '1–2 days',
  add column delivery_estimate_other_city text not null default '3–8 days';

update public.settings set
  whatsapp_number = '2347025789859',
  contact_phone = '+234 702 578 9859',
  instagram_url = 'https://www.instagram.com/dearfabricsng',
  contact_email = 'hi@dearfabrics.com'
where id = 1;

-- ── orders: tax ─────────────────────────────────────────────────────────────
alter table public.orders
  add column tax_rate_bps int not null default 0 check (tax_rate_bps >= 0),
  add column tax_total int not null default 0 check (tax_total >= 0);
alter table public.orders drop constraint orders_total_matches;
alter table public.orders add constraint orders_total_matches
  check (grand_total = items_subtotal + delivery_total + tax_total);

-- ── locations: estimates move to settings ───────────────────────────────────
drop view public.storefront_products;
alter table public.locations drop column delivery_estimate_text;

create view public.storefront_products with (security_invoker = true) as
select
  p.id, p.name, p.slug, p.description, p.colours, p.status, p.featured, p.created_at,
  p.sold_yards, p.stock_yards, p.low_stock_threshold, p.unit_price, p.sell_by,
  p.category_id, c.slug as category_slug, c.name as category_name,
  c.allowed_yardages, c.pricing_unit_yards,
  p.location_id, l.name as location_name, l.slug as location_slug, l.sort_order as location_sort_order,
  l.state as location_state,
  ep.discount_per_unit, ep.effective_unit_price,
  -- normalised per-yard price, so price filters/sorts compare per-yard and per-piece fairly
  round(ep.effective_unit_price::numeric / c.pricing_unit_yards)::int as effective_price_per_yard,
  ep.campaign_id, ep.campaign_name, ep.campaign_slug, ep.campaign_ends_at,
  (ep.discount_per_unit > 0) as on_sale,
  (select jsonb_build_object('url', i.url, 'variants', i.variants, 'alt', i.alt, 'is_placeholder', i.is_placeholder)
     from public.product_images i where i.product_id = p.id
     order by i.is_cover desc, i.sort_order limit 1) as cover_image
from public.products p
join public.categories c on c.id = p.category_id
join public.locations l on l.id = p.location_id
join public.product_effective_prices ep on ep.product_id = p.id;

grant select on public.storefront_products to anon, authenticated;

-- ── staff: no home location ─────────────────────────────────────────────────
alter table public.profiles drop column default_location_id;

-- ── functions ───────────────────────────────────────────────────────────────
create or replace function public.create_order_tx(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_order_id uuid := gen_random_uuid();
  v_order_number text;
  v_ttl int;
  v_item jsonb;
  v_ship jsonb;
  v_ship_ids jsonb := '{}'::jsonb;
  v_ship_id uuid;
  v_prod record;
  v_price record;
  v_need int;
  v_available int;
  v_items_subtotal int := 0;
  v_delivery_total int := 0;
  v_discount_total int := 0;
  v_tax_rate int;
  v_tax_total int;
begin
  perform public.expire_stale_orders();

  select pending_order_ttl_minutes, tax_rate_bps into v_ttl, v_tax_rate from public.settings where id = 1;

  -- Lock every product involved, in a stable order, to serialise concurrent checkouts.
  perform 1 from public.products
   where id in (select (e ->> 'product_id')::uuid from jsonb_array_elements(p -> 'items') e)
   order by id for update;

  -- Validate each product once (total yards across lines of the same product).
  for v_prod in
    select pr.id, pr.name, pr.status, pr.stock_yards, l.is_active as location_active,
           sum(((e ->> 'yards')::int) * ((e ->> 'quantity')::int))::int as need
      from jsonb_array_elements(p -> 'items') e
      join public.products pr on pr.id = (e ->> 'product_id')::uuid
      join public.locations l on l.id = pr.location_id
     group by pr.id, pr.name, pr.status, pr.stock_yards, l.is_active
  loop
    if v_prod.status <> 'active' or not v_prod.location_active then
      raise exception 'PRODUCT_UNAVAILABLE:%', v_prod.name using errcode = 'P0001';
    end if;
    v_available := v_prod.stock_yards - public.reserved_yards(v_prod.id);
    if v_prod.need > v_available then
      raise exception 'OUT_OF_STOCK:%:%', v_prod.name, greatest(v_available, 0) using errcode = 'P0001';
    end if;
  end loop;

  -- Prices must still match the single source of truth.
  for v_item in select * from jsonb_array_elements(p -> 'items') loop
    select * into v_price from public.product_effective_prices where product_id = (v_item ->> 'product_id')::uuid;
    if v_price.base_unit_price <> (v_item ->> 'unit_price')::int
       or v_price.discount_per_unit <> (v_item ->> 'discount_per_unit')::int then
      raise exception 'PRICE_CHANGED:%', v_item ->> 'product_name' using errcode = 'P0001';
    end if;
    v_items_subtotal := v_items_subtotal + (v_item ->> 'line_total')::int;
    v_discount_total := v_discount_total
      + (v_item ->> 'discount_per_unit')::int * ((v_item ->> 'yards')::int / (v_item ->> 'pricing_unit_yards')::int) * (v_item ->> 'quantity')::int;
  end loop;

  for v_ship in select * from jsonb_array_elements(p -> 'shipments') loop
    v_delivery_total := v_delivery_total + (v_ship ->> 'delivery_fee')::int;
  end loop;

  -- VAT on goods + delivery, rounded to the nearest kobo (mirrors domain/tax.ts).
  v_tax_total := round((v_items_subtotal + v_delivery_total)::numeric * v_tax_rate / 10000)::int;

  if v_items_subtotal <> (p -> 'totals' ->> 'items_subtotal')::int
     or v_delivery_total <> (p -> 'totals' ->> 'delivery_total')::int
     or v_tax_total <> (p -> 'totals' ->> 'tax_total')::int then
    raise exception 'TOTALS_MISMATCH' using errcode = 'P0001';
  end if;

  v_order_number := 'DF' || to_char(now() at time zone 'Africa/Lagos', 'YYMMDD') || '-' || nextval('public.order_number_seq');

  insert into public.orders (
    id, order_number, customer_name, email, phone,
    address_state, address_city, address_street, address_landmark, customer_note,
    items_subtotal, discount_total, delivery_total, tax_rate_bps, tax_total, grand_total,
    paystack_reference, expires_at
  ) values (
    v_order_id, v_order_number,
    p -> 'customer' ->> 'name', lower(p -> 'customer' ->> 'email'), p -> 'customer' ->> 'phone',
    p -> 'address' ->> 'state', p -> 'address' ->> 'city', p -> 'address' ->> 'street',
    nullif(p -> 'address' ->> 'landmark', ''), nullif(p ->> 'note', ''),
    v_items_subtotal, v_discount_total, v_delivery_total, v_tax_rate, v_tax_total, v_items_subtotal + v_delivery_total + v_tax_total,
    p ->> 'reference', now() + make_interval(mins => v_ttl)
  );

  for v_ship in select * from jsonb_array_elements(p -> 'shipments') loop
    insert into public.shipments (order_id, sequence, location_id, location_name, delivery_estimate_text, delivery_fee, items_subtotal)
    values (
      v_order_id, (v_ship ->> 'sequence')::int, (v_ship ->> 'location_id')::uuid,
      v_ship ->> 'location_name', v_ship ->> 'delivery_estimate_text',
      (v_ship ->> 'delivery_fee')::int, (v_ship ->> 'items_subtotal')::int
    ) returning id into v_ship_id;
    v_ship_ids := v_ship_ids || jsonb_build_object(v_ship ->> 'location_id', v_ship_id);
  end loop;

  for v_item in select * from jsonb_array_elements(p -> 'items') loop
    insert into public.order_items (
      order_id, shipment_id, product_id, location_id,
      product_name, product_slug, category_name, image_url, location_name,
      yards, quantity, unit_price, pricing_unit_yards, discount_per_unit,
      campaign_id, campaign_name, line_total
    ) values (
      v_order_id, (v_ship_ids ->> (v_item ->> 'location_id'))::uuid,
      (v_item ->> 'product_id')::uuid, (v_item ->> 'location_id')::uuid,
      v_item ->> 'product_name', v_item ->> 'product_slug', v_item ->> 'category_name',
      v_item ->> 'image_url', v_item ->> 'location_name',
      (v_item ->> 'yards')::int, (v_item ->> 'quantity')::int, (v_item ->> 'unit_price')::int,
      (v_item ->> 'pricing_unit_yards')::int, (v_item ->> 'discount_per_unit')::int,
      nullif(v_item ->> 'campaign_id', '')::uuid, v_item ->> 'campaign_name', (v_item ->> 'line_total')::int
    );
  end loop;

  insert into public.order_events (order_id, type, message)
  values (v_order_id, 'created', 'Order placed. Awaiting payment.');

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'grand_total', v_items_subtotal + v_delivery_total + v_tax_total,
    'expires_at', now() + make_interval(mins => v_ttl)
  );
end $$;

create or replace function public.order_public_json(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', o.id,
    'order_number', o.order_number,
    'customer_name', o.customer_name,
    'email', o.email,
    'payment_status', o.payment_status,
    'paid_at', o.paid_at,
    'created_at', o.created_at,
    'expires_at', o.expires_at,
    'address', jsonb_build_object('state', o.address_state, 'city', o.address_city,
                                  'street', o.address_street, 'landmark', o.address_landmark),
    'items_subtotal', o.items_subtotal,
    'discount_total', o.discount_total,
    'delivery_total', o.delivery_total,
    'tax_rate_bps', o.tax_rate_bps,
    'tax_total', o.tax_total,
    'grand_total', o.grand_total,
    'shipments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'sequence', s.sequence, 'location_name', s.location_name,
        'delivery_estimate_text', s.delivery_estimate_text, 'delivery_fee', s.delivery_fee,
        'items_subtotal', s.items_subtotal, 'status', s.status, 'tracking_note', s.tracking_note,
        'shipped_at', s.shipped_at, 'delivered_at', s.delivered_at,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'product_name', i.product_name, 'product_slug', i.product_slug, 'image_url', i.image_url,
            'yards', i.yards, 'quantity', i.quantity, 'unit_price', i.unit_price,
            'pricing_unit_yards', i.pricing_unit_yards, 'discount_per_unit', i.discount_per_unit,
            'campaign_name', i.campaign_name, 'line_total', i.line_total) order by i.created_at)
          from public.order_items i where i.shipment_id = s.id), '[]'::jsonb),
        'events', coalesce((
          select jsonb_agg(jsonb_build_object('type', e.type, 'message', e.message, 'created_at', e.created_at) order by e.created_at)
          from public.order_events e where e.shipment_id = s.id and not e.is_internal), '[]'::jsonb)
      ) order by s.sequence)
      from public.shipments s where s.order_id = o.id), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('type', e.type, 'message', e.message, 'created_at', e.created_at) order by e.created_at)
      from public.order_events e where e.order_id = o.id and e.shipment_id is null and not e.is_internal), '[]'::jsonb)
  )
  from public.orders o where o.id = p_order_id
$$;

create or replace function public.admin_summary(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.assert_admin();
  with o as (
    select * from public.orders where paid_at is not null and paid_at >= p_from and paid_at < p_to
  ), ship as (
    select s.* from public.shipments s join o on o.id = s.order_id
  ), per_order as (
    select order_id, count(*) as n from ship group by order_id
  )
  select jsonb_build_object(
    'revenue', coalesce((select sum(grand_total - refunded_amount) from o), 0),
    'orders', (select count(*) from o),
    'aov', coalesce((select round(avg(grand_total))::int from o), 0),
    'items_revenue', coalesce((select sum(items_subtotal) from o), 0),
    'delivery_revenue', coalesce((select sum(delivery_total) from o), 0),
    'discount_total', coalesce((select sum(discount_total) from o), 0),
    'tax_total', coalesce((select sum(tax_total) from o), 0),
    'refunds', coalesce((select sum(refunded_amount) from o), 0),
    'shipments', (select count(*) from ship),
    'split_orders', (select count(*) from per_order where n > 1),
    'split_share', coalesce((select round(100.0 * count(*) filter (where n > 1) / nullif(count(*), 0), 1) from per_order), 0)
  ) into r;
  return r;
end $$;
