-- Admin user moderation: block sign-in/API access and remove a user.
-- Safe to re-run.
alter table public.profiles add column if not exists is_blocked boolean not null default false;
alter table public.profiles add column if not exists blocked_reason text;
