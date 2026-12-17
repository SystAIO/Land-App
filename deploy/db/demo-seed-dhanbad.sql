-- SystIO Land — Dhanbad demo listings (mirrors mobile/src/data/demoData.ts).
-- Every row uses a stable UUID in the demo range, so this script can be re-run
-- and can delete only its own rows. Real user data is never touched.
--
-- Run as the app DB role:
--   PGPASSWORD="$DB_PASSWORD" psql -h 127.0.0.1 -U landapp -d land_app \
--     -v ON_ERROR_STOP=1 -f deploy/db/demo-seed-dhanbad.sql

create or replace function pg_temp.demo_img(p text)
returns text language sql immutable as $$
  select 'https://images.unsplash.com/' || p || '?auto=format&fit=crop&w=1200&q=80';
$$;

delete from public.properties where id::text like '00000000-0000-4000-8000-0000000013%';
delete from public.profiles where id::text like '00000000-0000-4000-8000-0000000000d%';

insert into public.profiles
  (id, phone, name, role, free_listing_used, onboarding_completed, phone_verified, created_at)
values
  ('00000000-0000-4000-8000-0000000000d1', '+919999000001', 'Dhanbad Demo Owner', 'owner', true, true, true, now() - interval '60 days'),
  ('00000000-0000-4000-8000-0000000000d2', '+919999000002', 'Dhanbad Demo Broker', 'broker', true, true, true, now() - interval '55 days');

insert into public.properties
  (id, owner_id, title, description, listing_type, property_type, price, area_value,
   area_unit, address, locality, city, state, pincode, latitude, longitude,
   boundary, images, youtube_url, nearby_landmarks, front_feet, status,
   is_featured, views_count, created_at, updated_at)
values
  (
    '00000000-0000-4000-8000-000000001301', '00000000-0000-4000-8000-0000000000d1',
    'Corner plot near Bank More',
    'A clear-title corner plot on a 25 ft road in central Dhanbad, close to Bank More market and Dhanbad Junction.',
    'sale', 'plot', 3200000, 1800, 'sqft',
    'Ward 12, Bank More', 'Bank More', 'Dhanbad', 'Jharkhand', '826001', 23.815, 86.428,
    '[{"latitude":23.8153,"longitude":86.4277},{"latitude":23.8153,"longitude":86.4283},{"latitude":23.8147,"longitude":86.4283},{"latitude":23.8147,"longitude":86.4277}]'::jsonb,
    ARRAY[pg_temp.demo_img('photo-1500382017468-9049fed747ef'), pg_temp.demo_img('photo-1500530855697-b586d89ba3ee'), pg_temp.demo_img('photo-1470770841072-f978cf4d019e'), pg_temp.demo_img('photo-1524813686514-a57563d77965')]::text[],
    null, '[{"name":"Bank More market","distance":"300 m"},{"name":"Dhanbad Junction","distance":"1.4 km"}]'::jsonb,
    '40', 'approved', true, 168, now() - interval '9 days', now() - interval '8 days'
  ),
  (
    '00000000-0000-4000-8000-000000001302', '00000000-0000-4000-8000-0000000000d2',
    'Furnished 2 BHK flat in Hirapur',
    'A well-maintained 2 BHK flat with lift, parking and security, close to Hirapur market.',
    'rent', 'flat', 18000, 1100, 'sqft',
    'Block C, Hirapur Main Road', 'Hirapur', 'Dhanbad', 'Jharkhand', '826001', 23.805, 86.41,
    '[]'::jsonb,
    ARRAY[pg_temp.demo_img('photo-1600607687939-ce8a6c25118c'), pg_temp.demo_img('photo-1600566753086-00f18fb6b3ea'), pg_temp.demo_img('photo-1600607687920-4e2a09cf159d'), pg_temp.demo_img('photo-1522708323590-d24dbb6b0267')]::text[],
    null, '[{"name":"Hirapur market","distance":"500 m"}]'::jsonb,
    null, 'approved', false, 96, now() - interval '7 days', now() - interval '6 days'
  ),
  (
    '00000000-0000-4000-8000-000000001303', '00000000-0000-4000-8000-0000000000d1',
    'Independent house in Saraidhela',
    'A spacious independent house with a compound, two bedrooms and a terrace, near Saraidhela market.',
    'sale', 'house', 7800000, 2200, 'sqft',
    'Saraidhela Road, Ward 8', 'Saraidhela', 'Dhanbad', 'Jharkhand', '826004', 23.8, 86.437,
    '[]'::jsonb,
    ARRAY[pg_temp.demo_img('photo-1600047509807-ba8f99d2cdde'), pg_temp.demo_img('photo-1512917774080-9991f1c4c750'), pg_temp.demo_img('photo-1580587771525-78b9dba3b914'), pg_temp.demo_img('photo-1600585154526-990dced4db0d')]::text[],
    null, '[{"name":"Saraidhela market","distance":"400 m"}]'::jsonb,
    '35', 'approved', true, 214, now() - interval '6 days', now() - interval '5 days'
  ),
  (
    '00000000-0000-4000-8000-000000001304', '00000000-0000-4000-8000-0000000000d2',
    'Ground floor shop near Steel Gate',
    'Ground-floor shop with glass frontage near Tata Steel, suitable for a pharmacy or service counter.',
    'rent', 'commercial', 28000, 900, 'sqft',
    'Steel Gate Road, near Tata Steel', 'Steel Gate', 'Dhanbad', 'Jharkhand', '826009', 23.807, 86.45,
    '[]'::jsonb,
    ARRAY[pg_temp.demo_img('photo-1497366216548-37526070297c'), pg_temp.demo_img('photo-1497366811353-6870744d04b2'), pg_temp.demo_img('photo-1524758631624-e2822e304c36'), pg_temp.demo_img('photo-1502672260266-1c1ef2d93688')]::text[],
    null, '[{"name":"Tata Steel gate","distance":"700 m"}]'::jsonb,
    null, 'approved', false, 143, now() - interval '4 days', now() - interval '3 days'
  ),
  (
    '00000000-0000-4000-8000-000000001305', '00000000-0000-4000-8000-0000000000d1',
    '2 acre agricultural land near Govindpur',
    'Level 2-acre parcel with a borewell and farm road access, with a clear 7/12 extract.',
    'sale', 'agricultural', 11000000, 2, 'acre',
    'Mouza Govindpur, Dhanbad–Govindpur road', 'Govindpur', 'Dhanbad', 'Jharkhand', '826001', 23.87, 86.48,
    '[{"latitude":23.871,"longitude":86.479},{"latitude":23.871,"longitude":86.481},{"latitude":23.869,"longitude":86.481},{"latitude":23.869,"longitude":86.479}]'::jsonb,
    ARRAY[pg_temp.demo_img('photo-1493246507139-91e8fad9978e'), pg_temp.demo_img('photo-1510798831971-661eb04b3739'), pg_temp.demo_img('photo-1500530855697-b586d89ba3ee'), pg_temp.demo_img('photo-1524813686514-a57563d77965')]::text[],
    null, '[{"name":"Govindpur market","distance":"2.5 km"}]'::jsonb,
    null, 'approved', false, 77, now() - interval '3 days', now() - interval '2 days'
  ),
  (
    '00000000-0000-4000-8000-000000001306', '00000000-0000-4000-8000-0000000000d2',
    'On-road property near Bank More',
    'Road-facing plot on the Bank More–Hirapur link road with wide frontage and utility access.',
    'sale', 'on_road', 4500000, 1500, 'sqft',
    'Bank More–Hirapur link road', 'Bank More', 'Dhanbad', 'Jharkhand', '826001', 23.81, 86.418,
    '[]'::jsonb,
    ARRAY[pg_temp.demo_img('photo-1470770841072-f978cf4d019e'), pg_temp.demo_img('photo-1500382017468-9049fed747ef'), pg_temp.demo_img('photo-1510798831971-661eb04b3739'), pg_temp.demo_img('photo-1493246507139-91e8fad9978e')]::text[],
    null, '[{"name":"Bank More","distance":"900 m"},{"name":"Hirapur","distance":"1.2 km"}]'::jsonb,
    '45', 'approved', false, 121, now() - interval '2 days', now() - interval '1 days'
  );

-- Approved Dhanbad listings also put the city in the shared registry.
insert into public.cities (name, name_key, state, latitude, longitude, source)
values ('Dhanbad', 'dhanbad', 'Jharkhand', 23.8103, 86.4312, 'seed')
on conflict (name_key) do nothing;
