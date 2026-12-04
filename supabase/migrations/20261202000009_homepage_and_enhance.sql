-- Homepage content managed from Admin → Homepage, plus AI photo enhancement bookkeeping.
--
-- 1. home_slides: the hero carousel (image, text, buttons, order, on/off).
-- 2. site_images: single editorial images (home "Our story" collage, About page hero).
--    Both start with the images that shipped in public/images, so nothing changes until the owner edits them.
-- 3. product_images.is_enhanced: marks photos produced by the "Enhance" tool (background clean-up only).
-- 4. ai_enhance_jobs: one row per Higgsfield request, for rate limiting, audit and the
--    "credits exhausted" notice (Higgsfield has no balance endpoint; a 403 means insufficient balance).

-- ── hero slides ────────────────────────────────────────────────────────────
create table public.home_slides (
  id uuid primary key default gen_random_uuid(),
  sort_order int not null default 0,
  is_active boolean not null default true,
  kicker text not null default '' check (char_length(kicker) <= 80),
  headline_1 text not null check (char_length(headline_1) between 1 and 60),
  headline_2 text not null default '' check (char_length(headline_2) <= 60),
  sentence text not null default '' check (char_length(sentence) <= 240),
  button_label text not null check (char_length(button_label) between 1 and 40),
  button_link text not null check (button_link ~ '^(/|https://)'),
  secondary_label text check (secondary_label is null or char_length(secondary_label) between 1 and 40),
  secondary_link text check (secondary_link is null or secondary_link ~ '^(/|https://)'),
  alt text not null default '' check (char_length(alt) <= 200),
  -- width → public URL. Desktop is 21:9 (1280/1920/2560), mobile is 4:3 (800/1200).
  desktop_variants jsonb not null,
  mobile_variants jsonb not null,
  -- Storage prefixes of uploaded images (null for the built-in files in public/), so replaced files can be deleted.
  desktop_storage_path text,
  mobile_storage_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint home_slides_secondary_pair check ((secondary_label is null) = (secondary_link is null))
);
create index home_slides_order on public.home_slides (sort_order);
create trigger home_slides_touch before update on public.home_slides for each row execute function public.touch_updated_at();

alter table public.home_slides enable row level security;
create policy home_slides_public_read on public.home_slides for select using (is_active or public.is_admin());
create policy home_slides_admin_write on public.home_slides for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ── single site images ─────────────────────────────────────────────────────
create table public.site_images (
  key text primary key check (key in ('home_story_main', 'home_story_detail', 'about_hero')),
  url text not null,
  variants jsonb not null default '{}'::jsonb,
  alt text not null default '' check (char_length(alt) <= 200),
  storage_path text,
  updated_at timestamptz not null default now()
);
create trigger site_images_touch before update on public.site_images for each row execute function public.touch_updated_at();

alter table public.site_images enable row level security;
create policy site_images_public_read on public.site_images for select using (true);
create policy site_images_admin_update on public.site_images for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ── defaults: what shipped in public/images ───────────────────────────────
insert into public.home_slides (sort_order, kicker, headline_1, headline_2, sentence, button_label, button_link, secondary_label, secondary_link, alt, desktop_variants, mobile_variants)
select s.ord, s.kicker, s.h1, s.h2, s.sentence, s.btn, s.link, s.sec_label, s.sec_link, s.alt,
       jsonb_build_object(
         '1280', '/images/hero/slides/' || s.id || '-21x9-1280.webp',
         '1920', '/images/hero/slides/' || s.id || '-21x9-1920.webp',
         '2560', '/images/hero/slides/' || s.id || '-21x9-2560.webp'),
       jsonb_build_object(
         '800', '/images/hero/slides/' || s.id || '-4x3-800.webp',
         '1200', '/images/hero/slides/' || s.id || '-4x3-1200.webp')
from (values
  (1, 'lace', '…fabrics, for every moment', 'Cut to your length.', 'Made to be remembered.',
   'Lace, Ankara, chiffon, linen and men''s fabrics, chosen for colour, drape and texture, and delivered across Nigeria.',
   'Shop fabrics', '/shop', 'Shop lace', '/shop/lace',
   'A woman in a champagne-gold beaded lace gown with a sheer crystal-studded train'),
  (2, 'aso-ebi', 'Aso-ebi, made easy', 'One fabric.', 'The whole celebration.',
   'Matching lace and aso-oke by the yard for engagements, weddings and every family occasion.',
   'Shop lace', '/shop/lace', null, null,
   'A couple in matching sage-green lace, agbada and aso-oke gele'),
  (3, 'mens', 'Men''s fabrics', 'Tailored for', 'the big day.',
   'Cashmere-wool blends, shadda brocade, senator and atiku cotton, in the colours your tailor asks for.',
   'Shop men''s fabrics', '/shop/mens-fabrics', null, null,
   'A man seated in a chocolate-brown agbada with an embroidered chest panel'),
  (4, 'ankara', 'Ankara', 'Bold prints.', 'Brighter moments.',
   'Wax prints in amber, indigo, terracotta and emerald, sold by the yard and ready for your tailor.',
   'Shop Ankara', '/shop/ankara', null, null,
   'A woman walking in a bold geometric Ankara dress with bell sleeves and a matching head wrap'),
  (5, 'chiffon', 'Chiffon & silk', 'Light enough', 'to move with you.',
   'Flowing chiffon for kaftans, boubous and wrap dresses that catch the breeze.',
   'Shop chiffon', '/shop/chiffon', null, null,
   'A woman seated in a draped saffron tie-dye silk kaftan')
) as s(ord, id, kicker, h1, h2, sentence, btn, link, sec_label, sec_link, alt);

insert into public.site_images (key, url, variants, alt) values
  ('home_story_main', '/images/about/brand-story-4x5-800.webp', '{"800": "/images/about/brand-story-4x5-800.webp"}',
   'Hands measuring a length of ivory lace on a tailor''s table'),
  ('home_story_detail', '/images/about/brand-story-lace-1x1-600.webp', '{"600": "/images/about/brand-story-lace-1x1-600.webp"}',
   'Close-up of the ivory lace''s floral pattern'),
  ('about_hero', '/images/about/about-hero-4x5-800.webp', '{"800": "/images/about/about-hero-4x5-800.webp"}',
   'Bolts of lace and Ankara arranged on shelves in warm light');

-- ── AI enhancement ─────────────────────────────────────────────────────────
alter table public.product_images add column is_enhanced boolean not null default false;

create table public.ai_enhance_jobs (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles (id) on delete cascade,
  request_id text,
  status text not null default 'submitted'
    check (status in ('submitted', 'completed', 'failed', 'rejected', 'insufficient_balance', 'error')),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_enhance_jobs_recent on public.ai_enhance_jobs (created_at desc);
create unique index ai_enhance_jobs_request on public.ai_enhance_jobs (request_id) where request_id is not null;
create trigger ai_enhance_jobs_touch before update on public.ai_enhance_jobs for each row execute function public.touch_updated_at();

-- Written only by the enhance-image Edge Function (service role). Admins may read it.
alter table public.ai_enhance_jobs enable row level security;
create policy ai_enhance_jobs_admin_read on public.ai_enhance_jobs for select to authenticated using (public.is_admin());
