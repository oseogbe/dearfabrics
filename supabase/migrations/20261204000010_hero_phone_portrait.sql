-- Phone hero images are now 9:16 portraits that fill the screen, with the slide's text over the
-- lower half (they were 4:3 crops shown above the text). Point the built-in slides at the new
-- files; slides uploaded in Admin → Homepage keep their own images until replaced there.
update public.home_slides
set mobile_variants = jsonb_build_object(
      '640', regexp_replace(mobile_variants ->> '800', '-4x3-800\.webp$', '-9x16-640.webp'))
where mobile_storage_path is null
  and mobile_variants ->> '800' ~ '^/images/hero/slides/[a-z-]+-4x3-800\.webp$';

comment on column public.home_slides.mobile_variants is
  'width → public URL of the phone image: 9:16 portrait (720/1080 when uploaded; 640 for the built-in files).';
