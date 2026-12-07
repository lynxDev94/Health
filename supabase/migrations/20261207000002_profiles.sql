-- One profile per user. Created by the app after the allowlist check passes.

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  theme text not null default 'ember'
    check (theme in ('ember', 'volt', 'gold', 'ice')),
  color_mode text not null default 'dark'
    check (color_mode in ('dark', 'light', 'system')),
  timezone text not null default 'Europe/Vilnius'
    check (char_length(timezone) between 1 and 64),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

revoke all on table public.profiles from anon, authenticated;
grant select, insert on table public.profiles to authenticated;
-- Only user-editable columns; user_id and created_at stay fixed.
grant update (display_name, theme, color_mode, timezone) on table public.profiles to authenticated;

create policy "profiles: read own"
  on public.profiles
  for select
  to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "profiles: insert own"
  on public.profiles
  for insert
  to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "profiles: update own"
  on public.profiles
  for update
  to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

-- No delete policy: profiles go away only when the auth user is deleted (cascade).

-- Migrations roll forward only. To undo while building:
--   drop table public.profiles;
