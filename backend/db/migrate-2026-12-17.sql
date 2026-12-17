-- Incremental migration for the 2026-12-17 mobile changes.
-- Safe to re-run. Apply to the live database with psql (or the SQL editor).
--
-- 1. Allow "On Road Property" as a property type.
-- 2. Store the optional frontage value ("Front: 40 ft") on a property.
-- 3. Remove the title/description length restrictions (there are no word limits now).

alter table public.properties drop constraint if exists properties_property_type_check;
alter table public.properties
  add constraint properties_property_type_check
  check (property_type in ('plot', 'flat', 'house', 'commercial', 'agricultural', 'on_road'));

alter table public.properties add column if not exists front_feet text;

alter table public.properties drop constraint if exists properties_title_length_check;
alter table public.properties drop constraint if exists properties_description_length_check;
