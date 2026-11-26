-- ════════════════════════════════════════════════════════════════════════════
-- Admin operations (SECURITY DEFINER + explicit role checks) and reporting.
-- Revenue = grand_total − refunded_amount over orders that were paid (paid_at set).
-- Times are bucketed in Africa/Lagos.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.assert_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN: admin access required' using errcode = '42501';
  end if;
end $$;

create or replace function public.assert_owner() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner() then
    raise exception 'FORBIDDEN: owner access required' using errcode = '42501';
  end if;
end $$;

-- Restock the not-yet-restocked items of a shipment (only if the order was paid, since
-- stock is deducted on payment).
create or replace function public.restock_shipment_items(p_shipment_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  it record;
  n int := 0;
begin
  if not exists (select 1 from public.shipments s join public.orders o on o.id = s.order_id
                 where s.id = p_shipment_id and o.paid_at is not null) then
    return 0;
  end if;
  for it in
    select id, product_id, yards * quantity as yards from public.order_items
     where shipment_id = p_shipment_id and not restocked
     order by product_id
     for update
  loop
    update public.products set stock_yards = stock_yards + it.yards, sold_yards = greatest(sold_yards - it.yards, 0)
     where id = it.product_id;
    update public.order_items set restocked = true where id = it.id;
    n := n + it.yards;
  end loop;
  return n;
end $$;
revoke execute on function public.restock_shipment_items(uuid) from public, anon, authenticated;

-- ── shipment status ─────────────────────────────────────────────────────────
create or replace function public.admin_update_shipment(
  p_shipment_id uuid, p_status public.shipment_status, p_tracking_note text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.shipments; o public.orders;
begin
  perform public.assert_admin();
  select * into s from public.shipments where id = p_shipment_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into o from public.orders where id = s.order_id;
  if o.payment_status <> 'paid' then
    raise exception 'ORDER_NOT_PAID: only paid orders can be fulfilled.' using errcode = 'P0001';
  end if;
  if p_status = 'cancelled' then
    raise exception 'USE_CANCEL: use admin_cancel_shipment to cancel (it restocks).' using errcode = 'P0001';
  end if;
  if s.status = 'cancelled' then
    raise exception 'SHIPMENT_CANCELLED' using errcode = 'P0001';
  end if;

  update public.shipments set
    status = p_status,
    tracking_note = coalesce(nullif(trim(p_tracking_note), ''), tracking_note),
    shipped_at = case when p_status in ('shipped', 'delivered') then coalesce(shipped_at, now()) else null end,
    delivered_at = case when p_status = 'delivered' then coalesce(delivered_at, now()) else null end
  where id = s.id;

  if p_status <> s.status then
    insert into public.order_events (order_id, shipment_id, type, message, created_by)
    values (s.order_id, s.id, 'status', s.location_name || ' · ' || initcap(p_status::text), auth.uid());
  end if;
  if nullif(trim(p_tracking_note), '') is not null and p_tracking_note is distinct from s.tracking_note then
    insert into public.order_events (order_id, shipment_id, type, message, created_by)
    values (s.order_id, s.id, 'tracking', trim(p_tracking_note), auth.uid());
  end if;
end $$;

create or replace function public.admin_add_order_note(
  p_order_id uuid, p_message text, p_shipment_id uuid default null, p_internal boolean default true
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if length(trim(coalesce(p_message, ''))) = 0 then raise exception 'EMPTY_NOTE'; end if;
  insert into public.order_events (order_id, shipment_id, type, message, is_internal, created_by)
  values (p_order_id, p_shipment_id, case when p_internal then 'internal_note' else 'note' end, trim(p_message), p_internal, auth.uid());
end $$;

-- ── refunds (recorded manually; the refund itself is done in Paystack) ──────
create or replace function public.record_refund_internal(p_order_id uuid, p_amount int, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if coalesce(p_amount, 0) <= 0 then return; end if;
  select * into o from public.orders where id = p_order_id for update;
  if o.paid_at is null then raise exception 'ORDER_NOT_PAID: nothing to refund.' using errcode = 'P0001'; end if;
  if o.refunded_amount + p_amount > o.paid_amount then
    raise exception 'REFUND_TOO_LARGE: refunds would exceed the amount paid.' using errcode = 'P0001';
  end if;
  update public.orders set refunded_amount = refunded_amount + p_amount where id = o.id;
  insert into public.order_events (order_id, type, message, is_internal, created_by)
  values (o.id, 'refund', 'Refund recorded: ₦' || to_char(p_amount / 100.0, 'FM999,999,999,990.##') || coalesce(' — ' || nullif(trim(p_note), ''), ''), true, auth.uid());
end $$;
revoke execute on function public.record_refund_internal(uuid, int, text) from public, anon, authenticated;

create or replace function public.admin_record_refund(p_order_id uuid, p_amount int, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  perform public.record_refund_internal(p_order_id, p_amount, p_note);
  update public.orders set payment_status = 'refunded'
   where id = p_order_id and refunded_amount >= paid_amount and payment_status = 'paid';
end $$;

-- Recompute the order's payment status after shipment cancellations.
create or replace function public.settle_order_after_cancel(p_order_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.shipments where order_id = p_order_id and status <> 'cancelled') then
    update public.orders set
      payment_status = case when paid_at is not null and refunded_amount > 0 then 'refunded'::public.payment_status
                            else 'cancelled'::public.payment_status end,
      cancelled_at = now(), cancel_reason = coalesce(p_reason, cancel_reason, 'cancelled by staff')
    where id = p_order_id;
  end if;
end $$;
revoke execute on function public.settle_order_after_cancel(uuid, text) from public, anon, authenticated;

create or replace function public.admin_cancel_shipment(
  p_shipment_id uuid, p_reason text default null, p_refund_amount int default 0
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.shipments; v_yards int;
begin
  perform public.assert_admin();
  select * into s from public.shipments where id = p_shipment_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if s.status = 'cancelled' then return jsonb_build_object('restocked_yards', 0); end if;
  if s.status = 'delivered' then
    raise exception 'ALREADY_DELIVERED: delivered shipments cannot be cancelled.' using errcode = 'P0001';
  end if;
  v_yards := public.restock_shipment_items(s.id);
  update public.shipments set status = 'cancelled', cancelled_at = now() where id = s.id;
  insert into public.order_events (order_id, shipment_id, type, message, created_by)
  values (s.order_id, s.id, 'cancel', s.location_name || ' shipment cancelled' || coalesce(': ' || nullif(trim(p_reason), ''), '') ||
          case when v_yards > 0 then format(' (%s yds restocked)', v_yards) else '' end, auth.uid());
  perform public.record_refund_internal(s.order_id, p_refund_amount, 'Shipment ' || s.sequence || ' · ' || s.location_name);
  perform public.settle_order_after_cancel(s.order_id, p_reason);
  return jsonb_build_object('restocked_yards', v_yards);
end $$;

create or replace function public.admin_cancel_order(
  p_order_id uuid, p_reason text default null, p_refund_amount int default 0
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; s record; v_total int := 0;
begin
  perform public.assert_admin();
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if o.payment_status in ('cancelled', 'refunded') and p_refund_amount = 0 then
    return jsonb_build_object('restocked_yards', 0);
  end if;
  for s in select id from public.shipments where order_id = o.id and status in ('processing', 'shipped') loop
    v_total := v_total + public.restock_shipment_items(s.id);
    update public.shipments set status = 'cancelled', cancelled_at = now() where id = s.id;
  end loop;
  insert into public.order_events (order_id, type, message, created_by)
  values (o.id, 'cancel', 'Order cancelled' || coalesce(': ' || nullif(trim(p_reason), ''), '') ||
          case when v_total > 0 then format(' (%s yds restocked)', v_total) else '' end, auth.uid());
  perform public.record_refund_internal(o.id, p_refund_amount, p_reason);
  update public.orders set
    payment_status = case when paid_at is not null and refunded_amount > 0 then 'refunded'::public.payment_status
                          else 'cancelled'::public.payment_status end,
    cancelled_at = now(), cancel_reason = coalesce(nullif(trim(p_reason), ''), 'cancelled by staff')
  where id = o.id;
  return jsonb_build_object('restocked_yards', v_total);
end $$;

-- ── locations ───────────────────────────────────────────────────────────────
create or replace function public.admin_location_usage(p_location_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'activeProducts', (select count(*) from public.products where location_id = p_location_id and status = 'active'),
    'totalProducts', (select count(*) from public.products where location_id = p_location_id),
    'unfulfilledShipments', (select count(*) from public.shipments s join public.orders o on o.id = s.order_id
                              where s.location_id = p_location_id and s.status in ('processing', 'shipped') and o.payment_status = 'paid'),
    'totalShipments', (select count(*) from public.shipments where location_id = p_location_id),
    'totalOrderItems', (select count(*) from public.order_items where location_id = p_location_id),
    'activeLocationCount', (select count(*) from public.locations where is_active)
  );
end $$;

-- Move products (non-archived by default) from one location to another. Paid shipments are
-- NOT moved: they stay with their original origin until fulfilled.
create or replace function public.admin_move_location_products(p_from uuid, p_to uuid, p_include_archived boolean default false) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform public.assert_admin();
  if p_from = p_to then raise exception 'SAME_LOCATION'; end if;
  if not exists (select 1 from public.locations where id = p_to and is_active) then
    raise exception 'TARGET_INACTIVE: choose an active location.' using errcode = 'P0001';
  end if;
  update public.products set location_id = p_to
   where location_id = p_from and (p_include_archived or status <> 'archived');
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.admin_archive_location_products(p_location_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform public.assert_admin();
  update public.products set status = 'archived' where location_id = p_location_id and status = 'active';
  get diagnostics n = row_count;
  return n;
end $$;

-- ════════════════════════════════════════════════════════════════════════════
-- Reporting
-- ════════════════════════════════════════════════════════════════════════════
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
    'refunds', coalesce((select sum(refunded_amount) from o), 0),
    'shipments', (select count(*) from ship),
    'split_orders', (select count(*) from per_order where n > 1),
    'split_share', coalesce((select round(100.0 * count(*) filter (where n > 1) / nullif(count(*), 0), 1) from per_order), 0)
  ) into r;
  return r;
end $$;

create or replace function public.admin_sales_series(p_from timestamptz, p_to timestamptz, p_bucket text default 'day')
returns table (bucket date, revenue bigint, orders bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if p_bucket not in ('day', 'week', 'month') then raise exception 'BAD_BUCKET'; end if;
  return query
  with buckets as (
    select generate_series(
      date_trunc(p_bucket, p_from at time zone 'Africa/Lagos'),
      date_trunc(p_bucket, (p_to - interval '1 second') at time zone 'Africa/Lagos'),
      ('1 ' || p_bucket)::interval
    )::date as b
  ), agg as (
    select date_trunc(p_bucket, paid_at at time zone 'Africa/Lagos')::date as b,
           sum(grand_total - refunded_amount)::bigint as revenue, count(*)::bigint as orders
      from public.orders
     where paid_at is not null and paid_at >= p_from and paid_at < p_to
     group by 1
  )
  select buckets.b, coalesce(agg.revenue, 0)::bigint, coalesce(agg.orders, 0)::bigint
    from buckets left join agg on agg.b = buckets.b
   order by buckets.b;
end $$;

-- Every location appears (LEFT JOIN from locations), so new cities show up with zeros.
create or replace function public.admin_sales_by_location(p_from timestamptz, p_to timestamptz)
returns table (location_id uuid, name text, is_active boolean, sort_order int,
               orders bigint, shipments bigint, items_revenue bigint, delivery_revenue bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select l.id, l.name, l.is_active, l.sort_order,
         count(distinct s.order_id)::bigint,
         count(s.id)::bigint,
         coalesce(sum(s.items_subtotal), 0)::bigint,
         coalesce(sum(s.delivery_fee), 0)::bigint
    from public.locations l
    left join (
      select s.* from public.shipments s join public.orders o on o.id = s.order_id
       where o.paid_at is not null and o.paid_at >= p_from and o.paid_at < p_to and s.status <> 'cancelled'
    ) s on s.location_id = l.id
   group by l.id
   order by l.sort_order, l.name;
end $$;

create or replace function public.admin_inventory_by_location()
returns table (location_id uuid, name text, is_active boolean, sort_order int,
               products bigint, active_products bigint, stock_yards bigint, stock_value bigint, low_stock bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select l.id, l.name, l.is_active, l.sort_order,
         count(p.id)::bigint,
         count(p.id) filter (where p.status = 'active')::bigint,
         coalesce(sum(p.stock_yards) filter (where p.status <> 'archived'), 0)::bigint,
         coalesce(sum((p.stock_yards / c.pricing_unit_yards)::bigint * p.unit_price) filter (where p.status <> 'archived'), 0)::bigint,
         count(p.id) filter (where p.status = 'active' and p.stock_yards <= p.low_stock_threshold)::bigint
    from public.locations l
    left join public.products p on p.location_id = l.id
    left join public.categories c on c.id = p.category_id
   group by l.id
   order by l.sort_order, l.name;
end $$;

create or replace function public.admin_sales_by_category(p_from timestamptz, p_to timestamptz)
returns table (category_name text, revenue bigint, yards bigint, lines bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select i.category_name, sum(i.line_total)::bigint, sum(i.yards * i.quantity)::bigint, count(*)::bigint
    from public.order_items i join public.orders o on o.id = i.order_id
    join public.shipments s on s.id = i.shipment_id
   where o.paid_at is not null and o.paid_at >= p_from and o.paid_at < p_to and s.status <> 'cancelled'
   group by i.category_name order by 2 desc;
end $$;

create or replace function public.admin_sales_by_product(p_from timestamptz, p_to timestamptz, p_limit int default 10)
returns table (product_id uuid, product_name text, revenue bigint, yards bigint, orders bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select i.product_id, max(i.product_name), sum(i.line_total)::bigint, sum(i.yards * i.quantity)::bigint, count(distinct i.order_id)::bigint
    from public.order_items i join public.orders o on o.id = i.order_id
    join public.shipments s on s.id = i.shipment_id
   where o.paid_at is not null and o.paid_at >= p_from and o.paid_at < p_to and s.status <> 'cancelled'
   group by i.product_id order by 3 desc limit p_limit;
end $$;

create or replace function public.admin_campaign_report(p_from timestamptz default '-infinity', p_to timestamptz default 'infinity')
returns table (campaign_id uuid, name text, slug text, orders bigint, revenue bigint, discount_given bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select c.id, c.name, c.slug,
         count(distinct i.order_id)::bigint,
         coalesce(sum(i.line_total), 0)::bigint,
         coalesce(sum(i.discount_per_unit * (i.yards / i.pricing_unit_yards) * i.quantity), 0)::bigint
    from public.campaigns c
    left join (
      select i.* from public.order_items i join public.orders o on o.id = i.order_id
       where o.paid_at is not null and o.paid_at >= p_from and o.paid_at < p_to
    ) i on i.campaign_id = c.id
   group by c.id order by c.starts_at desc;
end $$;

create or replace function public.admin_customers()
returns table (email text, name text, phone text, orders bigint, total_spent bigint, last_order_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return query
  select lower(o.email), (array_agg(o.customer_name order by o.created_at desc))[1],
         (array_agg(o.phone order by o.created_at desc))[1],
         count(*)::bigint, sum(o.grand_total - o.refunded_amount)::bigint, max(o.paid_at)
    from public.orders o
   where o.paid_at is not null
   group by lower(o.email)
   order by 5 desc;
end $$;

grant execute on function
  public.admin_update_shipment(uuid, public.shipment_status, text),
  public.admin_add_order_note(uuid, text, uuid, boolean),
  public.admin_record_refund(uuid, int, text),
  public.admin_cancel_shipment(uuid, text, int),
  public.admin_cancel_order(uuid, text, int),
  public.admin_location_usage(uuid),
  public.admin_move_location_products(uuid, uuid, boolean),
  public.admin_archive_location_products(uuid),
  public.admin_summary(timestamptz, timestamptz),
  public.admin_sales_series(timestamptz, timestamptz, text),
  public.admin_sales_by_location(timestamptz, timestamptz),
  public.admin_inventory_by_location(),
  public.admin_sales_by_category(timestamptz, timestamptz),
  public.admin_sales_by_product(timestamptz, timestamptz, int),
  public.admin_campaign_report(timestamptz, timestamptz),
  public.admin_customers()
to authenticated;
revoke execute on function
  public.admin_update_shipment(uuid, public.shipment_status, text),
  public.admin_add_order_note(uuid, text, uuid, boolean),
  public.admin_record_refund(uuid, int, text),
  public.admin_cancel_shipment(uuid, text, int),
  public.admin_cancel_order(uuid, text, int),
  public.admin_location_usage(uuid),
  public.admin_move_location_products(uuid, uuid, boolean),
  public.admin_archive_location_products(uuid),
  public.admin_summary(timestamptz, timestamptz),
  public.admin_sales_series(timestamptz, timestamptz, text),
  public.admin_sales_by_location(timestamptz, timestamptz),
  public.admin_inventory_by_location(),
  public.admin_sales_by_category(timestamptz, timestamptz),
  public.admin_sales_by_product(timestamptz, timestamptz, int),
  public.admin_campaign_report(timestamptz, timestamptz),
  public.admin_customers()
from public, anon;
