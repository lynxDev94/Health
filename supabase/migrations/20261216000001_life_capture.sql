-- Life L3: quick capture from the iPhone (personal capture tokens + one function) and
-- Waiting's "waiting n days".

-- When a task went into Waiting. Set by the database (not a client column): on insert
-- into Waiting and whenever the list changes to Waiting; cleared when it leaves.
alter table public.life_tasks add column waiting_since timestamptz;

-- Backfill without touching updated_at (its trigger would stamp the migration time).
alter table public.life_tasks disable trigger life_tasks_updated_at;
update public.life_tasks
  set waiting_since = updated_at
  where list = 'waiting' and waiting_since is null;
alter table public.life_tasks enable trigger life_tasks_updated_at;

create or replace function public.life_tasks_waiting_since()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.list <> 'waiting' then
    new.waiting_since := null;
  elsif tg_op = 'INSERT' or old.list is distinct from 'waiting' then
    new.waiting_since := now();
  else
    new.waiting_since := old.waiting_since;
  end if;
  return new;
end;
$$;

create trigger life_tasks_waiting_since
  before insert or update of list on public.life_tasks
  for each row execute function public.life_tasks_waiting_since();

-- Personal capture tokens (Settings → iPhone capture). Only the SHA-256 of a token is
-- stored; the token itself is shown once when it is made.
create table public.life_capture_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index life_capture_tokens_user_idx
  on public.life_capture_tokens (user_id, created_at desc);

-- For the capture rate limit (recent captures per user).
create index life_tasks_shortcut_recent_idx
  on public.life_tasks (user_id, created_at)
  where source = 'shortcut';

revoke all on table public.life_capture_tokens from anon, authenticated;
-- The hash is never read back by the app. user_id is readable so queries can filter on
-- it like every other table (RLS already limits rows to the user's own).
grant select (id, user_id, name, created_at, last_used_at, revoked_at)
  on table public.life_capture_tokens to authenticated;
grant insert (name, token_hash) on table public.life_capture_tokens to authenticated;
-- Revoking is the only change; a token can't be renamed or un-revoked.
grant update (revoked_at) on table public.life_capture_tokens to authenticated;

alter table public.life_capture_tokens enable row level security;

create policy "life_capture_tokens: read own" on public.life_capture_tokens
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_capture_tokens: insert own" on public.life_capture_tokens
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
-- Only an active token can be revoked, and only once.
create policy "life_capture_tokens: revoke own" on public.life_capture_tokens
  for update to authenticated
  using (
    user_id = (select auth.uid())
    and (select public.is_allowed())
    and revoked_at is null
  )
  with check (
    user_id = (select auth.uid())
    and (select public.is_allowed())
    and revoked_at is not null
  );

-- At most 5 active tokens per user, whoever inserts (the app or a direct API call).
-- SECURITY DEFINER: the count must see every active token of new.user_id's, whatever the
-- caller's policies (it only ever counts that user's own tokens).
create or replace function public.life_capture_tokens_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('life_capture_tokens:' || new.user_id::text, 0)
  );
  if (
    select count(*) from public.life_capture_tokens
    where user_id = new.user_id and revoked_at is null
  ) >= 5 then
    raise exception 'too many active capture tokens' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger life_capture_tokens_limit
  before insert on public.life_capture_tokens
  for each row execute function public.life_capture_tokens_limit();

revoke execute on function public.life_capture_tokens_limit() from public, anon, authenticated;

-- Saves one inbox item for the owner of a capture token. The way in for the iPhone
-- Shortcut: POST /hooks/life/inbox hashes the token and calls this with the publishable
-- (anon) key, so the raw token never reaches the database. Anyone with that public key can
-- call it directly too, so it checks everything itself: token, owner, sizes (characters
-- and bytes) and rate limit. Returns 'ok', 'unauthorized' (unknown or revoked token, or
-- the owner is no longer allowed: deliberately one answer), 'rate_limited' or 'invalid'.
create or replace function public.life_capture_with_token(
  p_token_hash text,
  p_title text,
  p_notes text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token_id uuid;
  v_user_id uuid;
  v_title text := btrim(coalesce(p_title, ''));
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return 'unauthorized';
  end if;

  select t.id, t.user_id into v_token_id, v_user_id
  from public.life_capture_tokens t
  join auth.users u on u.id = t.user_id
  join public.allowed_emails a on a.email = lower(u.email)
  where t.token_hash = p_token_hash
    and t.revoked_at is null
    -- The same owner check as public.is_allowed(), which needs a session.
    and u.email_confirmed_at is not null
    and coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google';
  if v_token_id is null then
    return 'unauthorized';
  end if;

  if char_length(v_title) not between 1 and 200
    or octet_length(v_title) > 1024
    or char_length(coalesce(v_notes, '')) > 4000
    or octet_length(coalesce(v_notes, '')) > 4096 then
    return 'invalid';
  end if;

  -- 10 a minute and 100 a day per user: plenty for dictation, little for a leaked token.
  -- The lock makes parallel requests count one after another.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('life_capture:' || v_user_id::text, 0)
  );
  if (
    select count(*) from public.life_tasks
    where user_id = v_user_id and source = 'shortcut'
      and created_at > now() - interval '1 minute'
  ) >= 10 or (
    select count(*) from public.life_tasks
    where user_id = v_user_id and source = 'shortcut'
      and created_at > now() - interval '1 day'
  ) >= 100 then
    return 'rate_limited';
  end if;

  insert into public.life_tasks (user_id, title, notes, list, source)
  values (v_user_id, v_title, v_notes, 'inbox', 'shortcut');

  update public.life_capture_tokens set last_used_at = now() where id = v_token_id;
  return 'ok';
end;
$$;

-- anon only: the route has no session. Signed-in users have no use for it.
revoke execute on function public.life_capture_with_token(text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.life_capture_with_token(text, text, text) to anon;

-- Migrations roll forward only. To undo while building:
--   drop function public.life_capture_with_token(text, text, text);
--   drop table public.life_capture_tokens;
--   drop function public.life_capture_tokens_limit();
--   drop index public.life_tasks_shortcut_recent_idx;
--   drop trigger life_tasks_waiting_since on public.life_tasks;
--   drop function public.life_tasks_waiting_since();
--   alter table public.life_tasks drop column waiting_since;
