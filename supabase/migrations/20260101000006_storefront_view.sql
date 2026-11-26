-- Storefront listing view: products + category rule + location + effective (campaign) price
-- + cover image, so the shop grid can filter/sort/paginate server-side in one query.
-- security_invoker → anon only sees active products in active categories/locations,
-- and only live campaigns contribute discounts.
create or replace view public.storefront_products with (security_invoker = true) as
select
  p.id, p.name, p.slug, p.description, p.colours, p.status, p.featured, p.created_at,
  p.sold_yards, p.stock_yards, p.low_stock_threshold, p.unit_price, p.sell_by,
  p.category_id, c.slug as category_slug, c.name as category_name,
  c.allowed_yardages, c.pricing_unit_yards,
  p.location_id, l.name as location_name, l.slug as location_slug, l.sort_order as location_sort_order,
  l.delivery_estimate_text,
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
