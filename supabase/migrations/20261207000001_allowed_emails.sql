-- Email allowlist: only these Google accounts may use the app.
-- Rows are managed from the Supabase SQL editor (or service role); there are no
-- policies or grants for app roles, so app users can neither read nor modify the list.

create table public.allowed_emails (
  email text primary key check (email = lower(email) and position('@' in email) > 1),
  created_at timestamptz not null default now()
);

alter table public.allowed_emails enable row level security;

-- No client access at all: the app asks public.is_allowed() instead, and the
-- auth hook below reads the table as its (security definer) owner.
revoke all on table public.allowed_emails from anon, authenticated;

-- True when the current user is on the allowlist, their email is confirmed and
-- they have a Google identity.
-- Reads the email from auth.users via auth.uid() (not the JWT email claim), so an
-- unconfirmed sign-up using someone else's address is never treated as allowed.
-- security definer so RLS policies on other tables can call it cheaply;
-- empty search_path so it cannot be hijacked by objects in other schemas.
create or replace function public.is_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.allowed_emails a on a.email = lower(u.email)
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
      and coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
  );
$$;

revoke execute on function public.is_allowed() from public, anon;
grant execute on function public.is_allowed() to authenticated;

-- Auth hook: refuse to create an auth user whose email is not on the allowlist,
-- so strangers never get a session at all. Enable it in the Supabase dashboard:
-- Authentication -> Hooks -> "Before User Created" -> Postgres -> public.hook_before_user_created.
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  new_email text := lower(coalesce(event -> 'user' ->> 'email', ''));
begin
  if exists (select 1 from public.allowed_emails where email = new_email) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'This app is private. This account does not have access.'
    )
  );
end;
$$;

revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;

-- Migrations roll forward only. To undo while building:
--   drop function public.hook_before_user_created(jsonb);
--   drop function public.is_allowed();
--   drop table public.allowed_emails;
