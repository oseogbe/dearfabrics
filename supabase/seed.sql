-- ════════════════════════════════════════════════════════════════════════════
-- Dear Fabrics — demo seed data
-- Locations Abuja / Lagos / Kano are SEED DATA ONLY: the owner manages cities in
-- Admin → Settings → Locations. Every image below is a generated PLACEHOLDER (see IMAGES.md).
-- Prices are kobo: 1250000 = ₦12,500.
-- ════════════════════════════════════════════════════════════════════════════

update public.settings set
  store_name = 'Dear Fabrics',
  tagline = '…fabrics And Jewelry Brand',
  contact_email = 'hello@example.com',            -- PLACEHOLDER: owner to replace
  contact_phone = '+234 800 000 0000',            -- PLACEHOLDER
  whatsapp_number = '2348000000000',              -- PLACEHOLDER (international format, no +)
  instagram_url = 'https://www.instagram.com/',   -- PLACEHOLDER
  base_delivery_fee = 500000,
  pending_order_ttl_minutes = 30
where id = 1;

insert into public.locations (name, slug, state, lat, lng, delivery_estimate_text, sort_order) values
  ('Abuja', 'abuja', 'FCT',   9.076479, 7.398574, '2–4 working days', 1),
  ('Lagos', 'lagos', 'Lagos', 6.524379, 3.379206, '1–3 working days', 2),
  ('Kano',  'kano',  'Kano', 12.002179, 8.591956, '3–5 working days', 3);

insert into public.categories (name, slug, description, allowed_yardages, pricing_unit_yards, sort_order, tile_image_url, banner_image_url) values
  ('Lace',          'lace',         'Corded, French, guipure and beaded lace for owambe-ready looks.', '{3,4,5,6}', 1, 1, '/images/categories/lace-tile.webp',         '/images/categories/lace-banner.webp'),
  ('Ankara',        'ankara',       'Bold wax prints, sold by the 6-yard piece.',                      '{6,12}',    6, 2, '/images/categories/ankara-tile.webp',       '/images/categories/ankara-banner.webp'),
  ('Chiffon',       'chiffon',      'Light, fluid chiffons that drape beautifully.',                     '{3,4,5,6}', 1, 3, '/images/categories/chiffon-tile.webp',      '/images/categories/chiffon-banner.webp'),
  ('Linen',         'linen',        'Breathable linens for easy, polished everyday wear.',               '{3,4,5,6}', 1, 4, '/images/categories/linen-tile.webp',        '/images/categories/linen-banner.webp'),
  ('Men''s fabrics', 'mens-fabrics', 'Cashmere blends, Atiku, brocade and senator fabrics for him.',      '{3,4,5,6}', 1, 5, '/images/categories/mens-fabrics-tile.webp', '/images/categories/mens-fabrics-banner.webp');

-- name, slug, category, location, price (kobo per unit), stock yards, featured, colours, material, width, created offset
with src (name, slug, cat, loc, price, stock, featured, colours, material, width, care, origin, descr, age_days) as (values
  ('Ivory Corded Lace',            'ivory-corded-lace',            'lace',         'lagos', 1250000, 60, true,  '{ivory}',           '100% polyester corded lace', '52 in', 'Dry clean only', 'Imported (France-style)', 'A crisp ivory corded lace with a scalloped edge: the classic choice for engagements and Sunday best.', 2),
  ('Champagne Beaded French Lace', 'champagne-beaded-french-lace', 'lace',         'lagos', 2200000, 30, true,  '{champagne,gold}',  'Beaded French lace on tulle', '50 in', 'Dry clean only. Store flat.', 'Imported', 'Hand-finished beading on a soft tulle base that catches the light with every step.', 5),
  ('Burgundy Guipure Lace',        'burgundy-guipure-lace',        'lace',         'abuja', 1500000, 24, false, '{burgundy,red}',    'Cotton-blend guipure', '48 in', 'Dry clean only', 'Imported', 'A rich, sculptural guipure in deep burgundy. Holds its shape for structured silhouettes.', 12),
  ('Emerald Sequin Tulle Lace',    'emerald-sequin-tulle-lace',    'lace',         'kano',  1800000,  8, false, '{green,emerald}',   'Sequinned tulle lace', '50 in', 'Dry clean only', 'Imported', 'Tonal emerald sequins on fine tulle for evening glamour.', 20),
  ('Sunburst Amber Ankara',        'sunburst-amber-ankara',        'ankara',       'kano',  1800000, 72, true,  '{amber,black}',     '100% cotton wax print', '46 in', 'Cold hand wash, dry in shade', 'Nigeria', 'Radiant amber rays on a deep black ground, sold by the 6-yard piece.', 1),
  ('Indigo Kola Nut Ankara',       'indigo-kola-nut-ankara',       'ankara',       'lagos', 1650000, 48, true,  '{indigo,blue}',     '100% cotton wax print', '46 in', 'Cold hand wash, dry in shade', 'Nigeria', 'A heritage kola-nut motif in layered indigos.', 6),
  ('Terracotta Geometric Ankara',  'terracotta-geometric-ankara',  'ankara',       'abuja', 1500000, 36, false, '{terracotta,orange}','100% cotton wax print', '46 in', 'Cold hand wash, dry in shade', 'Ghana', 'Earthy terracotta geometrics with crisp cream outlines.', 14),
  ('Emerald Wax Print Ankara',     'emerald-wax-print-ankara',     'ankara',       'kano',  2000000, 12, false, '{green,yellow}',    'Premium cotton wax print', '46 in', 'Cold hand wash, dry in shade', 'Nigeria', 'Deep emerald and gold circles in a premium, high-sheen wax.', 25),
  ('Blush Silk Chiffon',           'blush-silk-chiffon',           'chiffon',      'lagos',  650000, 80, true,  '{pink,blush}',      'Silk chiffon', '54 in', 'Hand wash cold or dry clean', 'Imported', 'Featherlight blush chiffon with a soft, liquid drape.', 3),
  ('Saffron Pleated Chiffon',      'saffron-pleated-chiffon',      'chiffon',      'abuja',  700000, 50, false, '{saffron,yellow}',  'Polyester chiffon, permanent pleats', '58 in', 'Hand wash cold', 'Imported', 'Permanent micro-pleats in our signature saffron.', 9),
  ('Midnight Printed Chiffon',     'midnight-printed-chiffon',     'chiffon',      'kano',   600000, 40, false, '{navy,black}',      'Printed georgette chiffon', '58 in', 'Hand wash cold', 'Imported', 'A delicate floral print on midnight navy.', 16),
  ('Sage Crinkle Chiffon',         'sage-crinkle-chiffon',         'chiffon',      'lagos',  550000,  5, false, '{green,sage}',      'Crinkle chiffon', '56 in', 'Hand wash cold', 'Imported', 'Soft sage chiffon with a natural crinkle texture.', 30),
  ('Natural Oat Linen',            'natural-oat-linen',            'linen',        'abuja',  900000, 70, true,  '{oat,beige}',       '100% linen', '57 in', 'Machine wash gentle', 'Imported', 'Undyed oat linen with a beautiful natural slub.', 4),
  ('Ochre Washed Linen',           'ochre-washed-linen',           'linen',        'lagos',  950000, 45, false, '{ochre,yellow}',    'Stone-washed linen', '57 in', 'Machine wash gentle', 'Imported', 'Pre-washed for softness in a warm ochre.', 11),
  ('Olive Stonewashed Linen',      'olive-stonewashed-linen',      'linen',        'kano',   850000, 30, false, '{olive,green}',     'Stone-washed linen', '57 in', 'Machine wash gentle', 'Imported', 'Relaxed olive linen that only gets better with wear.', 18),
  ('Chalk White Linen',            'chalk-white-linen',            'linen',        'abuja', 1000000,  0, false, '{white}',           'Heavyweight linen', '57 in', 'Machine wash gentle', 'Imported', 'A crisp, heavyweight white linen. Back soon.', 40),
  ('Charcoal Cashmere Wool Blend', 'charcoal-cashmere-wool-blend', 'mens-fabrics', 'lagos', 1400000, 40, true,  '{charcoal,grey}',   'Cashmere-wool blend', '60 in', 'Dry clean only', 'Imported (Italy-style)', 'A refined charcoal cashmere blend for kaftans and agbada.', 7),
  ('Royal Blue Shadda Brocade',    'royal-blue-shadda-brocade',    'mens-fabrics', 'kano',  1100000, 60, false, '{blue,royal}',      'Damask brocade (shadda)', '45 in', 'Dry clean recommended', 'Imported', 'A lustrous royal-blue damask with a tonal jacquard.', 10),
  ('Sand Senator Cotton',          'sand-senator-cotton',          'mens-fabrics', 'abuja',  750000, 50, false, '{sand,beige}',      'Cotton-poly senator fabric', '60 in', 'Machine wash cold', 'Imported', 'Smooth sand-toned senator fabric with a clean finish.', 13),
  ('Cream Atiku Cotton',           'cream-atiku-cotton',           'mens-fabrics', 'abuja',  800000, 36, false, '{cream,white}',     'Atiku cotton', '60 in', 'Machine wash cold', 'Imported', 'Subtle textured cream Atiku: a wardrobe staple.', 22)
)
insert into public.products (name, slug, category_id, location_id, unit_price, stock_yards, featured, colours,
                             material, width, care, origin, description, status, low_stock_threshold, created_at, sold_yards)
select s.name, s.slug, c.id, l.id, s.price, s.stock, s.featured, s.colours::text[],
       s.material, s.width, s.care, s.origin, s.descr, 'active',
       case when c.pricing_unit_yards > 1 then 12 else 10 end,
       now() - make_interval(days => s.age_days),
       (abs(hashtext(s.slug)) % 90)
from src s
join public.categories c on c.slug = s.cat
join public.locations l on l.slug = s.loc;

-- Two placeholder images per product: 1 = styled drape (cover), 2 = texture close-up.
insert into public.product_images (product_id, url, variants, alt, width, height, sort_order, is_cover, is_placeholder)
select p.id,
       '/images/products/' || p.slug || '-' || n || '-1600.webp',
       jsonb_build_object(
         '400',  '/images/products/' || p.slug || '-' || n || '-400.webp',
         '800',  '/images/products/' || p.slug || '-' || n || '-800.webp',
         '1600', '/images/products/' || p.slug || '-' || n || '-1600.webp'),
       case n when 1 then p.name || ', folded and draped on a warm neutral backdrop'
              else 'Close-up of the ' || lower(p.name) || ' texture' end,
       1600, 2000, n - 1, n = 1, true
from public.products p cross join generate_series(1, 2) n;

-- Campaigns: one LIVE (relative to seeding time) and one SCHEDULED.
insert into public.campaigns (name, slug, description, starts_at, ends_at, discount_type, discount_value, scope, priority,
                              headline, cta_label, cta_link, banner_image_url, banner_mobile_image_url) values
  ('Harmattan Lace Week', 'harmattan-lace-week', '15% off every lace for one week only.',
   now() - interval '1 day', now() + interval '6 days', 'percent', 15, 'categories', 10,
   'Harmattan Lace Week: 15% off all lace', 'Shop the sale', '/sale/harmattan-lace-week',
   '/images/campaigns/harmattan-lace-week-16x9.webp', '/images/campaigns/harmattan-lace-week-4x5.webp'),
  ('December Ankara Drop', 'december-ankara-drop', '₦2,000 off every 6-yard Ankara piece.',
   now() + interval '10 days', now() + interval '20 days', 'fixed', 200000, 'categories', 5,
   'The December Ankara Drop: ₦2,000 off every piece', 'Shop Ankara', '/sale/december-ankara-drop',
   '/images/campaigns/december-ankara-drop-16x9.webp', '/images/campaigns/december-ankara-drop-4x5.webp');

insert into public.campaign_categories (campaign_id, category_id)
select c.id, k.id from public.campaigns c join public.categories k on
  (c.slug = 'harmattan-lace-week' and k.slug = 'lace') or (c.slug = 'december-ankara-drop' and k.slug = 'ankara');
