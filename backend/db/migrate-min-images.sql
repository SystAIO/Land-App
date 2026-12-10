-- Allow sellers to publish a listing with a single photo.
-- Safe to re-run: drops the old four-photo constraint before recreating it.
alter table public.properties drop constraint if exists properties_min_images_check;

alter table public.properties
  add constraint properties_min_images_check
  check (status = 'draft' or coalesce(array_length(images, 1), 0) >= 1);
