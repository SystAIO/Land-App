-- Demo listings in Pune, Mumbai, Nashik and Nagpur with plot boundaries.
-- Safe to re-run: only rows with the stable 00000000-0000-4000-8000-000000003* prefix are replaced.
-- Run as the app DB role (same way as demo-seed.sql).

create or replace function pg_temp.maha_img(p text)
returns text language sql immutable as $$
  select 'https://images.unsplash.com/' || p || '?auto=format&fit=crop&w=1200&q=80';
$$;

delete from public.payments   where id::text like '00000000-0000-4000-8000-0000000032%';
delete from public.properties where id::text like '00000000-0000-4000-8000-0000000031%';
delete from public.profiles   where id::text like '00000000-0000-4000-8000-0000000030%';

insert into public.profiles
  (id, phone, name, role, free_listing_used, onboarding_completed, phone_verified, created_at)
values
  ('00000000-0000-4000-8000-000000003001', '+919900000001', 'Amit Kulkarni',  'owner',  true, true, true, now() - interval '120 days'),
  ('00000000-0000-4000-8000-000000003002', '+919900000002', 'Priya Deshmukh', 'broker', true, true, true, now() - interval '110 days'),
  ('00000000-0000-4000-8000-000000003003', '+919900000003', 'Rahul Pawar',    'owner',  true, true, true, now() - interval '100 days'),
  ('00000000-0000-4000-8000-000000003004', '+919900000004', 'Sunita Rao',     'broker', true, true, true, now() - interval '90 days');

insert into public.properties
  (id, owner_id, title, description, listing_type, property_type, price, area_value,
   area_unit, address, locality, city, state, pincode, latitude, longitude,
   boundary, images, youtube_url, nearby_landmarks, status, admin_note,
   is_featured, views_count, created_at, updated_at)
values
  (
    '00000000-0000-4000-8000-000000003101', '00000000-0000-4000-8000-000000003001',
    'NA plot near Kharadi', 'Ready-to-register residential plot on a 30 ft road with clear title.',
    'sale', 'plot', 4200000, 2400, 'sqft', 'Plot 8, Kharadi', 'Kharadi', 'Pune', 'Maharashtra', '411014',
    18.5511, 73.9266,
    '[{"latitude":18.5518,"longitude":73.9259},{"latitude":18.5518,"longitude":73.9273},{"latitude":18.5504,"longitude":73.9273},{"latitude":18.5504,"longitude":73.9259}]'::jsonb,
    ARRAY[pg_temp.maha_img('photo-1500382017468-9049fed747ef'), pg_temp.maha_img('photo-1500530855697-b586d89ba3ee'), pg_temp.maha_img('photo-1470770841072-f978cf4d019e'), pg_temp.maha_img('photo-1524813686514-a57563d77965')]::text[],
    null, '[{"name":"Kharadi market","distance":"700 m"},{"name":"EON IT Park","distance":"2 km"}]'::jsonb,
    'approved', null, true, 210, now() - interval '20 days', now() - interval '19 days'
  ),
  (
    '00000000-0000-4000-8000-000000003102', '00000000-0000-4000-8000-000000003002',
    'Farm land near Nashik road', 'Fertile plot with borewell and road frontage near Nashik Road.',
    'sale', 'agricultural', 6800000, 1.5, 'acre', 'Gat 42, Nashik Road', 'Nashik Road', 'Nashik', 'Maharashtra', '422101',
    19.9975, 73.7898,
    '[{"latitude":20.0001,"longitude":73.7878},{"latitude":20.0001,"longitude":73.7918},{"latitude":19.9951,"longitude":73.7918},{"latitude":19.9951,"longitude":73.7878}]'::jsonb,
    ARRAY[pg_temp.maha_img('photo-1500382017468-9049fed747ef'), pg_temp.maha_img('photo-1500530855697-b586d89ba3ee'), pg_temp.maha_img('photo-1470770841072-f978cf4d019e'), pg_temp.maha_img('photo-1493246507139-91e8fad9978e')]::text[],
    null, '[{"name":"Nashik Road station","distance":"3 km"}]'::jsonb,
    'approved', null, true, 156, now() - interval '18 days', now() - interval '17 days'
  ),
  (
    '00000000-0000-4000-8000-000000003103', '00000000-0000-4000-8000-000000003003',
    'Plot near Hinjewadi Phase 3', 'Corner plot in a developing layout close to Hinjewadi IT park.',
    'sale', 'plot', 5600000, 3000, 'sqft', 'Plot 21, Hinjewadi', 'Hinjewadi', 'Pune', 'Maharashtra', '411057',
    18.5901, 73.7391,
    '[{"latitude":18.5908,"longitude":73.7383},{"latitude":18.5908,"longitude":73.7399},{"latitude":18.5894,"longitude":73.7399},{"latitude":18.5894,"longitude":73.7383}]'::jsonb,
    ARRAY[pg_temp.maha_img('photo-1500382017468-9049fed747ef'), pg_temp.maha_img('photo-1524813686514-a57563d77965'), pg_temp.maha_img('photo-1470770841072-f978cf4d019e'), pg_temp.maha_img('photo-1500530855697-b586d89ba3ee')]::text[],
    null, '[{"name":"Hinjewadi Phase 3","distance":"1.5 km"}]'::jsonb,
    'approved', null, false, 132, now() - interval '15 days', now() - interval '14 days'
  ),
  (
    '00000000-0000-4000-8000-000000003104', '00000000-0000-4000-8000-000000003004',
    'Residential plot in Navi Mumbai', 'Well-connected plot near Panvel with upcoming metro access.',
    'sale', 'plot', 9200000, 1800, 'sqft', 'Sector 8, Panvel', 'Panvel', 'Mumbai', 'Maharashtra', '410206',
    18.9894, 73.1083,
    '[{"latitude":18.9901,"longitude":73.1074},{"latitude":18.9901,"longitude":73.1092},{"latitude":18.9887,"longitude":73.1092},{"latitude":18.9887,"longitude":73.1074}]'::jsonb,
    ARRAY[pg_temp.maha_img('photo-1500382017468-9049fed747ef'), pg_temp.maha_img('photo-1500530855697-b586d89ba3ee'), pg_temp.maha_img('photo-1470770841072-f978cf4d019e'), pg_temp.maha_img('photo-1524813686514-a57563d77965')]::text[],
    null, '[{"name":"Panvel station","distance":"2 km"},{"name":"Metro station","distance":"1 km"}]'::jsonb,
    'approved', null, true, 188, now() - interval '12 days', now() - interval '11 days'
  ),
  (
    '00000000-0000-4000-8000-000000003105', '00000000-0000-4000-8000-000000003001',
    'Commercial plot near Nagpur ring road', 'High-visibility plot on the ring road, suitable for retail or office.',
    'sale', 'commercial', 12500000, 4500, 'sqft', 'Wardha Road, Nagpur', 'Wardha Road', 'Nagpur', 'Maharashtra', '440021',
    21.1458, 79.0882,
    '[{"latitude":21.1465,"longitude":79.0873},{"latitude":21.1465,"longitude":79.0891},{"latitude":21.1451,"longitude":79.0891},{"latitude":21.1451,"longitude":79.0873}]'::jsonb,
    ARRAY[pg_temp.maha_img('photo-1500382017468-9049fed747ef'), pg_temp.maha_img('photo-1524813686514-a57563d77965'), pg_temp.maha_img('photo-1470770841072-f978cf4d019e'), pg_temp.maha_img('photo-1500530855697-b586d89ba3ee')]::text[],
    null, '[{"name":"Nagpur ring road","distance":"500 m"}]'::jsonb,
    'approved', null, false, 99, now() - interval '9 days', now() - interval '8 days'
  ),
  (
    '00000000-0000-4000-8000-000000003106', '00000000-0000-4000-8000-000000003002',
    'Plot in Andheri West', 'Residential plot in a established neighbourhood with all amenities nearby.',
    'sale', 'plot', 15500000, 1600, 'sqft', 'Lokhandwala, Andheri West', 'Andheri West', 'Mumbai', 'Maharashtra', '400053',
    19.1334, 72.7882,
    '[{"latitude":19.1341,"longitude":72.7873},{"latitude":19.1341,"longitude":72.7891},{"latitude":19.1327,"longitude":72.7891},{"latitude":19.1327,"longitude":72.7873}]'::jsonb,
    ARRAY[pg_temp.maha_img('photo-1500382017468-9049fed747ef'), pg_temp.maha_img('photo-1500530855697-b586d89ba3ee'), pg_temp.maha_img('photo-1470770841072-f978cf4d019e'), pg_temp.maha_img('photo-1493246507139-91e8fad9978e')]::text[],
    null, '[{"name":"Lokhandwala market","distance":"400 m"},{"name":"Metro line 1","distance":"1.2 km"}]'::jsonb,
    'approved', null, true, 241, now() - interval '6 days', now() - interval '5 days'
  );

insert into public.payments (user_id, property_id, amount, currency, status, kind, paid_at)
select owner_id, id, 0, 'INR', 'paid', 'free_listing', now()
from public.properties
where id::text like '00000000-0000-4000-8000-0000000031%';
