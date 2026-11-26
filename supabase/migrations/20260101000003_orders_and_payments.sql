-- ════════════════════════════════════════════════════════════════════════════
-- Order creation, payment confirmation, expiry, public tracking.
-- Only the service role (Edge Functions) may call the write functions here.
-- ════════════════════════════════════════════════════════════════════════════

-- ── expire stale pending orders ─────────────────────────────────────────────
-- Unpaid orders hold a stock reservation until expires_at (settings.pending_order_ttl_minutes,
-- default 30). Reservations stop counting the moment expires_at passes (see reserved_yards),
-- so this sweep only tidies statuses; it is called by create-order and order-status and can
-- also be scheduled with pg_cron (see README).
create or replace function public.expire_stale_orders() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  with expired as (
    update public.orders
       set payment_status = 'cancelled', cancelled_at = now(), cancel_reason = 'expired'
     where payment_status = 'pending_payment' and expires_at <= now()
    returning id
  ), s as (
    update public.shipments set status = 'cancelled', cancelled_at = now()
     where order_id in (select id from expired) and status <> 'cancelled'
    returning id
  ), ev as (
    insert into public.order_events (order_id, type, message)
    select id, 'cancel', 'Order expired: payment was not completed in time.' from expired
    returning 1
  )
  select count(*) into n from expired;
  return n;
end $$;

-- ── create order (one transaction) ──────────────────────────────────────────
-- Called ONLY by the create-order Edge Function, which has already validated the input
-- with zod, recomputed every price from product_effective_prices, validated yardage,
-- grouped lines into shipments and computed delivery fees with calculateShipmentFee().
-- This function re-checks everything that could have changed in between, under row
-- locks, so the database stays consistent even if two customers race for the last yards:
--   * product still active, location still active
--   * yardage allowed by the category (also enforced by trigger order_items_yardage)
--   * price per unit and campaign discount still equal to product_effective_prices NOW
--     (DECISION: the campaign that is valid at order creation is the one honoured; an
--      order started a second before a campaign ends gets the price valid when the order
--      is created, and that price is locked into the order snapshot for payment)
--   * stock minus live reservations covers the requested yards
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
begin
  perform public.expire_stale_orders();

  select pending_order_ttl_minutes into v_ttl from public.settings where id = 1;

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

  if v_items_subtotal <> (p -> 'totals' ->> 'items_subtotal')::int
     or v_delivery_total <> (p -> 'totals' ->> 'delivery_total')::int then
    raise exception 'TOTALS_MISMATCH' using errcode = 'P0001';
  end if;

  v_order_number := 'DF' || to_char(now() at time zone 'Africa/Lagos', 'YYMMDD') || '-' || nextval('public.order_number_seq');

  insert into public.orders (
    id, order_number, customer_name, email, phone,
    address_state, address_city, address_street, address_landmark, customer_note,
    items_subtotal, discount_total, delivery_total, grand_total,
    paystack_reference, expires_at
  ) values (
    v_order_id, v_order_number,
    p -> 'customer' ->> 'name', lower(p -> 'customer' ->> 'email'), p -> 'customer' ->> 'phone',
    p -> 'address' ->> 'state', p -> 'address' ->> 'city', p -> 'address' ->> 'street',
    nullif(p -> 'address' ->> 'landmark', ''), nullif(p ->> 'note', ''),
    v_items_subtotal, v_discount_total, v_delivery_total, v_items_subtotal + v_delivery_total,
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
    'grand_total', v_items_subtotal + v_delivery_total,
    'expires_at', now() + make_interval(mins => v_ttl)
  );
end $$;

create or replace function public.set_order_paystack_access(p_order_id uuid, p_access_code text) returns void
language sql security definer set search_path = '' as $$
  update public.orders set paystack_access_code = p_access_code where id = p_order_id
$$;

-- ── mark paid (idempotent) ──────────────────────────────────────────────────
-- Called by paystack-webhook / order-status ONLY after Paystack's Verify Transaction
-- confirmed status=success, amount and currency. Duplicate webhooks are no-ops.
create or replace function public.mark_order_paid(
  p_order_id uuid, p_reference text, p_amount int, p_currency text, p_paid_at timestamptz, p_channel text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o public.orders;
  it record;
  v_stock int;
  v_shortfall boolean := false;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    return jsonb_build_object('result', 'not_found');
  end if;
  if o.paid_at is not null then
    return jsonb_build_object('result', 'already_paid', 'order_number', o.order_number);
  end if;
  if o.paystack_reference is distinct from p_reference then
    insert into public.order_events (order_id, type, message, is_internal)
    values (o.id, 'system', 'Payment reference mismatch: ' || coalesce(p_reference, '∅'), true);
    return jsonb_build_object('result', 'reference_mismatch');
  end if;
  if p_amount <> o.grand_total or upper(p_currency) <> o.currency then
    insert into public.order_events (order_id, type, message, is_internal)
    values (o.id, 'system', format('Payment amount/currency mismatch: got %s %s, expected %s %s',
      p_amount, p_currency, o.grand_total, o.currency), true);
    return jsonb_build_object('result', 'amount_mismatch');
  end if;

  -- Deduct stock: yards × quantity per line, locking products in a stable order.
  for it in
    select oi.product_id, sum(oi.yards * oi.quantity)::int as need
      from public.order_items oi
     where oi.order_id = o.id
     group by oi.product_id
     order by oi.product_id
  loop
    select stock_yards into v_stock from public.products where id = it.product_id for update;
    if v_stock < it.need then
      v_shortfall := true;
    end if;
    update public.products
       set stock_yards = greatest(stock_yards - it.need, 0),
           sold_yards = sold_yards + it.need
     where id = it.product_id;
  end loop;

  update public.orders
     set payment_status = 'paid', paid_at = coalesce(p_paid_at, now()), paid_amount = p_amount,
         cancelled_at = null, cancel_reason = null, stock_shortfall = v_shortfall
   where id = o.id;

  -- A late payment for an order that had expired revives its shipments.
  update public.shipments set status = 'processing', cancelled_at = null
   where order_id = o.id and status = 'cancelled';

  insert into public.order_events (order_id, type, message)
  values (o.id, 'payment', 'Payment confirmed' || coalesce(' via ' || p_channel, '') || '.');

  if o.payment_status = 'cancelled' then
    insert into public.order_events (order_id, type, message, is_internal)
    values (o.id, 'system', 'Payment arrived after the order had ' || coalesce(o.cancel_reason, 'been cancelled') || '. Order revived.', true);
  end if;
  if v_shortfall then
    insert into public.order_events (order_id, type, message, is_internal)
    values (o.id, 'system', 'STOCK SHORTFALL: not enough yards were left for this order. Contact the customer or refund.', true);
  end if;

  return jsonb_build_object('result', 'paid', 'order_number', o.order_number, 'stock_shortfall', v_shortfall);
end $$;

-- ── public order view (shared shape for confirmation + tracking) ────────────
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

-- Public tracking: order number + matching email OR phone (last 10 digits).
create or replace function public.track_order(p_order_number text, p_contact text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_id uuid;
  v_contact text := lower(trim(coalesce(p_contact, '')));
  v_digits text := right(regexp_replace(coalesce(p_contact, ''), '\D', '', 'g'), 10);
begin
  if length(v_contact) < 5 then return null; end if;
  select id into v_id from public.orders
   where upper(order_number) = upper(trim(p_order_number))
     and (lower(email) = v_contact
          or (length(v_digits) = 10 and right(regexp_replace(phone, '\D', '', 'g'), 10) = v_digits));
  if v_id is null then return null; end if;
  return public.order_public_json(v_id) - 'email';
end $$;

-- ── rate limiting ───────────────────────────────────────────────────────────
create or replace function public.hit_rate_limit(p_key text, p_window_seconds int, p_max int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits int;
begin
  insert into public.rate_limits (key, window_start, hits) values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into v_hits;
  delete from public.rate_limits where window_start < now() - interval '1 day';
  return v_hits <= p_max;  -- true = allowed
end $$;

-- ── lock down EXECUTE ───────────────────────────────────────────────────────
revoke execute on function public.expire_stale_orders() from public, anon, authenticated;
revoke execute on function public.create_order_tx(jsonb) from public, anon, authenticated;
revoke execute on function public.set_order_paystack_access(uuid, text) from public, anon, authenticated;
revoke execute on function public.mark_order_paid(uuid, text, int, text, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.order_public_json(uuid) from public, anon, authenticated;
revoke execute on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.expire_stale_orders() to service_role;
grant execute on function public.create_order_tx(jsonb) to service_role;
grant execute on function public.set_order_paystack_access(uuid, text) to service_role;
grant execute on function public.mark_order_paid(uuid, text, int, text, timestamptz, text) to service_role;
grant execute on function public.order_public_json(uuid) to service_role;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;
grant execute on function public.track_order(text, text) to anon, authenticated;
grant execute on function public.get_available_stock(uuid[]) to anon, authenticated;
