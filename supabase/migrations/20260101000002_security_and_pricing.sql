-- ════════════════════════════════════════════════════════════════════════════
-- Roles, location guards, campaign price resolution, RLS
-- ════════════════════════════════════════════════════════════════════════════

-- ── role helpers ────────────────────────────────────────────────────────────
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()))
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'owner')
$$;

create or replace function public.current_role_name() returns text
language sql stable security definer set search_path = '' as $$
  select role::text from public.profiles where id = (select auth.uid())
$$;

-- Never leave the store without an owner.
create or replace function public.profiles_keep_an_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'DELETE' and old.role = 'owner') or (tg_op = 'UPDATE' and old.role = 'owner' and new.role <> 'owner') then
    if not exists (select 1 from public.profiles where role = 'owner' and id <> old.id) then
      raise exception 'LAST_OWNER: The store must keep at least one owner.' using errcode = 'check_violation';
    end if;
  end if;
  return coalesce(new, old);
end $$;
create trigger profiles_keep_owner before update or delete on public.profiles
  for each row execute function public.profiles_keep_an_owner();

-- ── location guards ─────────────────────────────────────────────────────────
-- Hard delete of a USED location is blocked by the foreign keys (ON DELETE RESTRICT)
-- on products, shipments and order_items. This trigger adds the rules FKs can't express.
create or replace function public.locations_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_active_products int;
  v_unfulfilled int;
begin
  if (tg_op = 'UPDATE' and old.is_active and not new.is_active) or (tg_op = 'DELETE' and old.is_active) then
    if not exists (select 1 from public.locations where is_active and id <> old.id) then
      raise exception 'LAST_ACTIVE_LOCATION: At least one active location must always exist.'
        using errcode = 'check_violation';
    end if;
  end if;

  if tg_op = 'UPDATE' and old.is_active and not new.is_active then
    select count(*) into v_active_products from public.products where location_id = old.id and status = 'active';
    select count(*) into v_unfulfilled
      from public.shipments s join public.orders o on o.id = s.order_id
      where s.location_id = old.id and s.status in ('processing', 'shipped') and o.payment_status = 'paid';
    if v_active_products > 0 or v_unfulfilled > 0 then
      raise exception 'LOCATION_IN_USE: % active product(s) and % unfulfilled shipment(s) still use this location.',
        v_active_products, v_unfulfilled using errcode = 'check_violation';
    end if;
  end if;

  return coalesce(new, old);
end $$;
create trigger locations_guard before update or delete on public.locations
  for each row execute function public.locations_guard();

-- ── campaign status + effective prices (SINGLE SOURCE OF TRUTH) ─────────────
create or replace function public.campaign_status(c public.campaigns) returns text
language sql stable as $$
  select case
    when not c.is_active then 'disabled'
    when now() < c.starts_at then 'scheduled'
    when now() >= c.ends_at then 'ended'
    else 'live'
  end
$$;

-- Effective price per pricing unit for every product, with the winning live campaign.
-- Rules (mirrored in supabase/functions/_shared/domain/campaigns.ts):
--   * live = is_active and starts_at <= now() < ends_at
--   * no stacking: highest priority, then biggest discount, then lowest campaign id
--   * percent → round(unit_price * pct / 100); fixed → amount off per pricing unit
--   * never below ₦0
-- Used by the storefront (anon: RLS limits it to active products + live campaigns)
-- and by create-order (service role) at order-creation time.
create or replace view public.product_effective_prices with (security_invoker = true) as
with live as (
  select * from public.campaigns
  where is_active and now() >= starts_at and now() < ends_at
),
candidates as (
  select
    p.id as product_id,
    c.id as campaign_id,
    c.priority,
    least(
      p.unit_price,
      case when c.discount_type = 'percent' then round(p.unit_price * c.discount_value / 100.0)::int
           else c.discount_value end
    ) as discount
  from public.products p
  join live c on (
    c.scope = 'all'
    or (c.scope = 'categories' and exists (
      select 1 from public.campaign_categories cc where cc.campaign_id = c.id and cc.category_id = p.category_id))
    or (c.scope = 'products' and exists (
      select 1 from public.campaign_products cp where cp.campaign_id = c.id and cp.product_id = p.id))
  )
  where not exists (
    select 1 from public.campaign_excluded_products ex where ex.campaign_id = c.id and ex.product_id = p.id)
),
best as (
  select distinct on (product_id) *
  from candidates
  order by product_id, priority desc, discount desc, campaign_id::text asc
)
select
  p.id as product_id,
  p.unit_price as base_unit_price,
  coalesce(b.discount, 0) as discount_per_unit,
  p.unit_price - coalesce(b.discount, 0) as effective_unit_price,
  b.campaign_id,
  c.name as campaign_name,
  c.slug as campaign_slug,
  c.ends_at as campaign_ends_at
from public.products p
left join best b on b.product_id = p.id
left join public.campaigns c on c.id = b.campaign_id;

-- Yards held by unexpired unpaid orders (stock reservation).
create or replace function public.reserved_yards(p_product uuid) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(oi.yards * oi.quantity), 0)::int
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where oi.product_id = p_product
    and o.payment_status = 'pending_payment'
    and o.expires_at > now()
$$;
revoke execute on function public.reserved_yards(uuid) from public, anon, authenticated;

-- Public: yards still available to buy (stock minus live reservations) for active products.
create or replace function public.get_available_stock(p_ids uuid[]) returns table (product_id uuid, available_yards int)
language sql stable security definer set search_path = '' as $$
  select p.id, greatest(p.stock_yards - public.reserved_yards(p.id), 0)
  from public.products p
  where p.id = any (p_ids) and p.status = 'active'
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Row-level security: ON for every table.
-- ════════════════════════════════════════════════════════════════════════════
alter table public.profiles enable row level security;
alter table public.locations enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_products enable row level security;
alter table public.campaign_categories enable row level security;
alter table public.campaign_excluded_products enable row level security;
alter table public.settings enable row level security;
alter table public.orders enable row level security;
alter table public.shipments enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.rate_limits enable row level security;

-- profiles: admins can see the team; changes go through the admin-staff function (service role).
create policy profiles_admin_read on public.profiles for select to authenticated using (public.is_admin());

-- locations: public sees active; admins see all; only the OWNER manages them (Settings).
create policy locations_public_read on public.locations for select using (is_active or public.is_admin());
create policy locations_owner_insert on public.locations for insert to authenticated with check (public.is_owner());
create policy locations_owner_update on public.locations for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy locations_owner_delete on public.locations for delete to authenticated using (public.is_owner());

-- categories
create policy categories_public_read on public.categories for select using (is_active or public.is_admin());
create policy categories_admin_write on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- products: public sees ONLY active products.
create policy products_public_read on public.products for select using (status = 'active' or public.is_admin());
create policy products_admin_write on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy product_images_public_read on public.product_images for select
  using (exists (select 1 from public.products p where p.id = product_id));  -- inherits products RLS
create policy product_images_admin_write on public.product_images for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- campaigns: public sees ONLY live campaigns.
create policy campaigns_public_read on public.campaigns for select
  using ((is_active and now() >= starts_at and now() < ends_at) or public.is_admin());
create policy campaigns_admin_write on public.campaigns for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy campaign_products_read on public.campaign_products for select
  using (exists (select 1 from public.campaigns c where c.id = campaign_id));
create policy campaign_products_admin on public.campaign_products for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy campaign_categories_read on public.campaign_categories for select
  using (exists (select 1 from public.campaigns c where c.id = campaign_id));
create policy campaign_categories_admin on public.campaign_categories for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy campaign_excluded_read on public.campaign_excluded_products for select
  using (exists (select 1 from public.campaigns c where c.id = campaign_id));
create policy campaign_excluded_admin on public.campaign_excluded_products for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- settings: public read (store info, delivery fee — nothing secret); owner updates.
create policy settings_public_read on public.settings for select using (true);
create policy settings_owner_update on public.settings for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- orders & co.: admins READ only. Creation and payment state are service-role only
-- (Edge Functions); admin changes go through SECURITY DEFINER RPCs that check the role.
create policy orders_admin_read on public.orders for select to authenticated using (public.is_admin());
create policy shipments_admin_read on public.shipments for select to authenticated using (public.is_admin());
create policy order_items_admin_read on public.order_items for select to authenticated using (public.is_admin());
create policy order_events_admin_read on public.order_events for select to authenticated using (public.is_admin());

-- newsletter: anyone can subscribe; only admins can read.
create policy newsletter_public_insert on public.newsletter_subscribers for insert with check (true);
create policy newsletter_admin_read on public.newsletter_subscribers for select to authenticated using (public.is_admin());

-- rate_limits: no policies → service role only.

grant select on public.product_effective_prices to anon, authenticated;
