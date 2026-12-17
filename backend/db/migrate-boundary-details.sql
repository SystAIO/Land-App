-- Free-form boundary measurements (Front / Back / Length / Width / custom).
-- Safe to re-run.
alter table public.properties add column if not exists boundary_details jsonb not null default '[]'::jsonb;

alter table public.properties drop constraint if exists properties_boundary_details_check;
alter table public.properties
  add constraint properties_boundary_details_check
  check (jsonb_typeof(boundary_details) = 'array');
