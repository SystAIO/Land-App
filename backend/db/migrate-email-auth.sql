-- Email/password + email OTP authentication migration.
-- Safe to re-run. Apply as the DB owner (postgres) BEFORE restarting land-app.
-- Keeps phone/phone_verified columns for historical data only; they are no longer used by auth.

create extension if not exists pgcrypto;

alter table public.profiles
  add column if not exists email_verified boolean not null default false;

-- Existing accounts that already had a verified phone or admin role keep access
-- once they set a password via Forgot password.
update public.profiles
   set email_verified = true
 where email is not null
   and (role = 'admin' or phone_verified = true);

create table if not exists public.email_otps (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  purpose text not null check (purpose in ('email_verification', 'password_reset')),
  otp_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists email_otps_lookup_idx
  on public.email_otps (lower(email), purpose, created_at desc);

create index if not exists email_otps_cleanup_idx
  on public.email_otps (created_at);

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'landapp') then
    grant usage on schema public to landapp;
    grant select, insert, update, delete on public.email_otps to landapp;
    grant usage, select on all sequences in schema public to landapp;
  end if;
end
$$;
