-- Public image bucket. Admin uploads are resized/compressed to WebP in the browser first.
-- Folders: products/<product_id>/..., categories/..., campaigns/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/webp', 'image/avif', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy media_public_read on storage.objects for select using (bucket_id = 'media');
create policy media_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_admin());
create policy media_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_admin()) with check (bucket_id = 'media' and public.is_admin());
create policy media_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());

-- Staff can have a home location: the Shipments queue opens on it (e.g. Lagos staff → Lagos queue).
alter table public.profiles add column default_location_id uuid references public.locations (id) on delete set null;

-- Campaign banners: 16:9 for desktop + 4:5 crop for mobile.
alter table public.campaigns add column banner_mobile_image_url text;
