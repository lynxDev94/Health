-- RLS check. Paste into the Supabase SQL editor and run the whole file.
-- Everything runs inside one transaction that is rolled back, so it leaves no data behind.
-- Each check raises an exception on failure; success ends with "RLS check passed".
--
-- Throwaway auth users:
--   allowed  (a1) rls-allowed@example.test   confirmed Google user, on the allowlist
--   outsider (b2) rls-outsider@example.test  confirmed Google user, NOT on the allowlist
--   spoofer  (c3) rls-allowed@example.test-like JWT email claim but unconfirmed account
--
-- The allowlist is also enforced before sign-up by the Before User Created hook
-- (public.hook_before_user_created); this file checks the database layer only.

begin;

insert into auth.users (id, email, aud, role, email_confirmed_at, raw_app_meta_data)
values
  ('00000000-0000-4000-8000-0000000000a1', 'rls-allowed@example.test', 'authenticated', 'authenticated', now(), '{"provider":"google","providers":["google"]}'),
  ('00000000-0000-4000-8000-0000000000b2', 'rls-outsider@example.test', 'authenticated', 'authenticated', now(), '{"provider":"google","providers":["google"]}'),
  ('00000000-0000-4000-8000-0000000000c3', 'rls-spoofer@example.test', 'authenticated', 'authenticated', null, '{"provider":"email","providers":["email"]}');

insert into public.allowed_emails (email) values ('rls-allowed@example.test');

insert into public.profiles (user_id, display_name)
values
  ('00000000-0000-4000-8000-0000000000a1', 'Allowed'),
  ('00000000-0000-4000-8000-0000000000b2', 'Outsider'),
  ('00000000-0000-4000-8000-0000000000c3', 'Spoofer');

-- 0. Every table in public has RLS on, and every policy uses is_allowed().
do $$
declare bad text;
begin
  select string_agg(c.relname, ', ') into bad
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  if bad is not null then raise exception 'FAIL: RLS disabled on %', bad; end if;

  select string_agg(tablename || '.' || policyname, ', ') into bad
  from pg_policies
  where schemaname = 'public'
    and coalesce(qual, '') || coalesce(with_check, '') not like '%is_allowed()%';
  if bad is not null then raise exception 'FAIL: policies without is_allowed(): %', bad; end if;
end $$;

-- 1. Anonymous: no table access, cannot call is_allowed().
set local role anon;
do $$
begin
  begin
    perform 1 from public.profiles;
    raise exception 'FAIL: anon can query profiles';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.allowed_emails;
    raise exception 'FAIL: anon can query allowed_emails';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.is_allowed();
    raise exception 'FAIL: anon can execute is_allowed()';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 2. Signed in, NOT on the allowlist: sees nothing, cannot write.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  if public.is_allowed() then raise exception 'FAIL: outsider is allowed'; end if;

  select count(*) into n from public.profiles;
  if n <> 0 then raise exception 'FAIL: outsider sees % profile rows', n; end if;

  begin
    perform 1 from public.allowed_emails;
    raise exception 'FAIL: outsider can query allowed_emails';
  exception when insufficient_privilege then null;
  end;

  update public.profiles set display_name = 'hacked';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: outsider updated % profiles', n; end if;

  begin
    insert into public.allowed_emails (email) values ('rls-outsider@example.test');
    raise exception 'FAIL: outsider inserted into allowed_emails';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.profiles (user_id, display_name)
    values ('00000000-0000-4000-8000-0000000000b2', 'again');
    raise exception 'FAIL: outsider inserted a profile';
  exception
    when insufficient_privilege then null;
    when unique_violation then raise exception 'FAIL: outsider insert reached the table';
  end;
end $$;
reset role;

-- 3. Spoofed token: JWT email claim matches the allowlist, but the account is
--    unconfirmed and not Google. Must not be treated as allowed.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000c3","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  if public.is_allowed() then raise exception 'FAIL: spoofed email claim is allowed'; end if;
  select count(*) into n from public.profiles;
  if n <> 0 then raise exception 'FAIL: spoofer sees % profile rows', n; end if;
end $$;
reset role;

-- 4. Signed in AND on the allowlist: sees and changes only their own rows.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  if not public.is_allowed() then raise exception 'FAIL: allowed user is not allowed'; end if;

  select count(*) into n from public.profiles;
  if n <> 1 then raise exception 'FAIL: allowed user sees % profile rows (expected 1)', n; end if;

  begin
    perform 1 from public.allowed_emails;
    raise exception 'FAIL: allowed user can query allowed_emails (should use is_allowed())';
  exception when insufficient_privilege then null;
  end;

  update public.profiles set display_name = 'x' where user_id = '00000000-0000-4000-8000-0000000000b2';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: allowed user updated another user''s profile'; end if;

  update public.profiles set theme = 'volt' where user_id = '00000000-0000-4000-8000-0000000000a1';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: allowed user cannot update own profile'; end if;

  begin
    update public.profiles set created_at = now() - interval '1 year';
    raise exception 'FAIL: allowed user can rewrite created_at';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.profiles (user_id, display_name)
    values ('00000000-0000-4000-8000-0000000000d4', 'someone else');
    raise exception 'FAIL: allowed user inserted a profile for another user id';
  exception when insufficient_privilege then null;
  end;

  begin
    delete from public.profiles;
    raise exception 'FAIL: allowed user can delete profiles';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 5. Same allowed email claim but a different user id cannot read the owner's row.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.profiles where user_id = '00000000-0000-4000-8000-0000000000a1';
  if n <> 0 then raise exception 'FAIL: other uid with allowed email claim reads owner row'; end if;
end $$;
reset role;

-- 6. Before User Created hook refuses unknown emails and accepts listed ones.
do $$
begin
  if public.hook_before_user_created('{"user":{"email":"stranger@example.test"}}') ? 'error' is not true then
    raise exception 'FAIL: hook accepted an unlisted email';
  end if;
  if public.hook_before_user_created('{"user":{"email":"RLS-Allowed@example.test"}}') <> '{}'::jsonb then
    raise exception 'FAIL: hook refused a listed email';
  end if;
end $$;

do $$ begin raise notice 'RLS check passed'; end $$;

rollback;
