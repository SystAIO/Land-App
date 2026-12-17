-- Approved listings can introduce new cities. Store them server-side so every
-- user sees the same city list. Safe to re-run.
create table if not exists public.cities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_key text not null,
  state text not null default '',
  latitude double precision not null,
  longitude double precision not null,
  source text not null default 'listing',
  created_at timestamptz not null default now()
);

create unique index if not exists cities_name_key_unique on public.cities (name_key);

-- Dhanbad is a built-in city; keep it in the shared registry as well.
insert into public.cities (name, name_key, state, latitude, longitude, source)
values ('Dhanbad', 'dhanbad', 'Jharkhand', 23.8103, 86.4312, 'seed')
on conflict (name_key) do nothing;
