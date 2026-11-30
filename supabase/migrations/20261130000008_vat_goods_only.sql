-- VAT is charged on goods only (not delivery). Same SQL as migration 7 except the tax base.
-- Existing orders keep the tax_total they were placed with.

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

  -- VAT on goods only (not delivery), rounded to the nearest kobo (mirrors domain/tax.ts).
  v_tax_total := round(v_items_subtotal::numeric * v_tax_rate / 10000)::int;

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

