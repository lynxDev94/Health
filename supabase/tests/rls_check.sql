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

-- 7. Habits: a second allowed user (e5, the "partner") owns a habit; a1 must not
--    see it, log on it or add to it. Logs must match the habit type.
insert into auth.users (id, email, aud, role, email_confirmed_at, raw_app_meta_data)
values ('00000000-0000-4000-8000-0000000000e5', 'rls-partner@example.test', 'authenticated', 'authenticated', now(), '{"provider":"google","providers":["google"]}');
insert into public.allowed_emails (email) values ('rls-partner@example.test');

insert into public.habits (id, user_id, name, type, frequency, start_date)
values
  ('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-0000000000a1', 'Mobility', 'do', 'daily', current_date),
  ('00000000-0000-4000-8000-00000000f002', '00000000-0000-4000-8000-0000000000a1', 'No smoking', 'avoid', 'daily', current_date),
  ('00000000-0000-4000-8000-00000000f003', '00000000-0000-4000-8000-0000000000a1', 'Old habit', 'do', 'daily', current_date),
  ('00000000-0000-4000-8000-00000000f009', '00000000-0000-4000-8000-0000000000e5', 'Partner steps', 'do', 'daily', current_date);
insert into public.habits (id, user_id, name, type, target, step, unit, frequency, start_date)
values
  ('00000000-0000-4000-8000-00000000f004', '00000000-0000-4000-8000-0000000000a1', 'Steps', 'amount', 8000, 1000, 'steps', 'daily', current_date),
  ('00000000-0000-4000-8000-00000000f00a', '00000000-0000-4000-8000-0000000000e5', 'Partner water', 'amount', 8, 1, 'glasses', 'daily', current_date);
update public.habits set archived_at = now() where id = '00000000-0000-4000-8000-00000000f003';
insert into public.habit_logs (habit_id, user_id, date)
values ('00000000-0000-4000-8000-00000000f009', '00000000-0000-4000-8000-0000000000e5', current_date);
insert into public.habits (id, user_id, name, type, frequency, start_date)
values ('00000000-0000-4000-8000-00000000f00b', '00000000-0000-4000-8000-0000000000e5', 'Partner no sugar', 'avoid', 'daily', current_date);
insert into public.habit_logs (habit_id, user_id, date, slip)
values ('00000000-0000-4000-8000-00000000f00b', '00000000-0000-4000-8000-0000000000e5', current_date, true);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int; v numeric;
begin
  select count(*) into n from public.habits;
  if n <> 4 then raise exception 'FAIL: a1 sees % habits (expected own 4)', n; end if;
  select count(*) into n from public.habit_logs;
  if n <> 0 then raise exception 'FAIL: a1 sees % habit logs of another user', n; end if;

  update public.habits set name = 'mine' where id = '00000000-0000-4000-8000-00000000f009';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 renamed the partner''s habit'; end if;

  delete from public.habit_logs where habit_id = '00000000-0000-4000-8000-00000000f009';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 deleted the partner''s logs'; end if;

  -- Log on another user's habit, in a1's own name.
  begin
    insert into public.habit_logs (habit_id, date) values ('00000000-0000-4000-8000-00000000f009', current_date);
    raise exception 'FAIL: a1 logged on the partner''s habit';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;

  -- Log in another user's name.
  begin
    insert into public.habit_logs (habit_id, user_id, date)
    values ('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-0000000000e5', current_date);
    raise exception 'FAIL: a1 logged in the partner''s name';
  exception when insufficient_privilege then null;
  end;

  -- Type mismatches are refused by the trigger.
  begin
    insert into public.habit_logs (habit_id, date, value) values ('00000000-0000-4000-8000-00000000f001', current_date, 5);
    raise exception 'FAIL: value accepted on a "do" habit';
  exception when check_violation then null;
  end;
  begin
    insert into public.habit_logs (habit_id, date) values ('00000000-0000-4000-8000-00000000f002', current_date);
    raise exception 'FAIL: non-slip log accepted on an "avoid" habit';
  exception when check_violation then null;
  end;

  -- Archived habits take no new logs.
  begin
    insert into public.habit_logs (habit_id, date) values ('00000000-0000-4000-8000-00000000f003', current_date);
    raise exception 'FAIL: log accepted on an archived habit';
  exception when check_violation then null;
  end;

  -- Type and start date are fixed; habits can't be deleted.
  begin
    update public.habits set type = 'avoid' where id = '00000000-0000-4000-8000-00000000f001';
    raise exception 'FAIL: a1 changed a habit''s type';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.habits;
    raise exception 'FAIL: a1 can delete habits';
  exception when insufficient_privilege then null;
  end;

  -- Can't change the partner's log, or create a habit in the partner's name.
  update public.habit_logs set slip = false where habit_id = '00000000-0000-4000-8000-00000000f009';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 updated the partner''s log'; end if;
  begin
    insert into public.habits (user_id, name, type, start_date)
    values ('00000000-0000-4000-8000-0000000000e5', 'planted', 'do', current_date);
    raise exception 'FAIL: a1 created a habit for the partner';
  exception when insufficient_privilege then null;
  end;

  -- The database sets ids, owners and timestamps, not the client.
  begin
    insert into public.habits (name, type, start_date, archived_at)
    values ('x', 'do', current_date, now());
    raise exception 'FAIL: a1 set archived_at on insert';
  exception when insufficient_privilege then null;
  end;

  -- Logs outside the habit's date range are refused.
  begin
    insert into public.habit_logs (habit_id, date) values ('00000000-0000-4000-8000-00000000f001', current_date + 30);
    raise exception 'FAIL: log accepted a month in the future';
  exception when check_violation then null;
  end;
  begin
    insert into public.habit_logs (habit_id, date) values ('00000000-0000-4000-8000-00000000f001', current_date - 1);
    raise exception 'FAIL: log accepted before the habit started';
  exception when check_violation then null;
  end;

  -- add_habit_amount adds the habit's own step, twice, on a1's own habit…
  v := public.add_habit_amount('00000000-0000-4000-8000-00000000f004', current_date);
  v := public.add_habit_amount('00000000-0000-4000-8000-00000000f004', current_date);
  if v <> 2000 then raise exception 'FAIL: add_habit_amount gave % (expected 2000)', v; end if;

  -- latest_habit_slips only returns the caller's own slips.
  select count(*) into n from public.latest_habit_slips(current_date + 1);
  if n <> 0 then raise exception 'FAIL: latest_habit_slips returned % rows of another user', n; end if;

  -- …but does nothing on the partner's habit or on a non-amount habit.
  v := public.add_habit_amount('00000000-0000-4000-8000-00000000f00a', current_date);
  if v is not null then raise exception 'FAIL: add_habit_amount worked on the partner''s habit'; end if;
  v := public.add_habit_amount('00000000-0000-4000-8000-00000000f001', current_date);
  if v is not null then raise exception 'FAIL: add_habit_amount worked on a "do" habit'; end if;
end $$;
reset role;

-- 8. Outsider (signed in, not allowlisted) sees no habits and cannot create one.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.habits;
  if n <> 0 then raise exception 'FAIL: outsider sees % habits', n; end if;
  begin
    insert into public.habits (name, type, start_date) values ('x', 'do', current_date);
    raise exception 'FAIL: outsider created a habit';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 9. Exercises: allowlisted users read, nobody writes; outsiders and anon see nothing.
--    The media bucket is private and readable only by allowlisted users.
do $$
declare b record;
begin
  select public, file_size_limit into b from storage.buckets where id = 'exercise-media';
  if not found then raise exception 'FAIL: exercise-media bucket missing'; end if;
  if b.public then raise exception 'FAIL: exercise-media bucket is public'; end if;
end $$;

set local role anon;
do $$
begin
  begin
    perform 1 from public.exercises;
    raise exception 'FAIL: anon can query exercises';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.exercises;
  if n <> 0 then raise exception 'FAIL: outsider sees % exercises', n; end if;
  select count(*) into n from storage.objects where bucket_id = 'exercise-media';
  if n <> 0 then raise exception 'FAIL: outsider sees % media objects', n; end if;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.exercises;
  if n < 1000 then raise exception 'FAIL: allowed user sees only % exercises', n; end if;
  begin
    update public.exercises set name = 'x' where id = '0025';
    raise exception 'FAIL: allowed user can update exercises';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.exercises (id, source, name, slug) values ('x', 'exercises_dataset', 'x', 'x');
    raise exception 'FAIL: allowed user can insert exercises';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name) values ('exercise-media', 'gifs/planted.gif');
    raise exception 'FAIL: allowed user can upload media';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 10. Workouts: the partner (e5) has a session with an exercise and a set; a1 must not
--     see, change or add to it, and a1 can have only one active session.
insert into public.workout_sessions (id, user_id, type, date)
values ('00000000-0000-4000-8000-00000000d009', '00000000-0000-4000-8000-0000000000e5', 'gym', current_date);
insert into public.session_exercises (id, session_id, user_id, exercise_id, position)
values ('00000000-0000-4000-8000-00000000d019', '00000000-0000-4000-8000-00000000d009', '00000000-0000-4000-8000-0000000000e5', '0025', 0);
insert into public.sets (session_exercise_id, user_id, set_number, weight_kg, reps, done)
values ('00000000-0000-4000-8000-00000000d019', '00000000-0000-4000-8000-0000000000e5', 1, 60, 8, true);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int; own_session uuid; own_exercise uuid;
begin
  select count(*) into n from public.workout_sessions;
  if n <> 0 then raise exception 'FAIL: a1 sees % sessions of another user', n; end if;
  select count(*) into n from public.session_exercises;
  if n <> 0 then raise exception 'FAIL: a1 sees % session exercises of another user', n; end if;
  select count(*) into n from public.sets;
  if n <> 0 then raise exception 'FAIL: a1 sees % sets of another user', n; end if;

  update public.workout_sessions set rpe = 1 where id = '00000000-0000-4000-8000-00000000d009';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 updated the partner''s session'; end if;
  delete from public.sets;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 deleted the partner''s sets'; end if;

  -- Adding an exercise to the partner's session, in a1's own name.
  begin
    insert into public.session_exercises (session_id, exercise_id, position)
    values ('00000000-0000-4000-8000-00000000d009', '0025', 1);
    raise exception 'FAIL: a1 added to the partner''s session';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  -- Logging a set on the partner's exercise.
  begin
    insert into public.sets (session_exercise_id, set_number, reps)
    values ('00000000-0000-4000-8000-00000000d019', 2, 5);
    raise exception 'FAIL: a1 logged a set on the partner''s session';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  -- Creating a session in the partner's name.
  begin
    insert into public.workout_sessions (user_id, type, date)
    values ('00000000-0000-4000-8000-0000000000e5', 'gym', current_date);
    raise exception 'FAIL: a1 created a session for the partner';
  exception when insufficient_privilege then null;
  end;

  -- Own session works; a second active one is refused; far-off dates are refused.
  insert into public.workout_sessions (type, date) values ('gym', current_date) returning id into own_session;
  begin
    insert into public.workout_sessions (type, date) values ('boxing', current_date);
    raise exception 'FAIL: a1 started a second active session';
  exception when unique_violation then null;
  end;
  begin
    insert into public.workout_sessions (type, date) values ('gym', current_date + 30);
    raise exception 'FAIL: session accepted a month in the future';
  exception when check_violation then null;
  end;
  insert into public.session_exercises (session_id, exercise_id, position)
  values (own_session, '0025', 0) returning id into own_exercise;
  insert into public.sets (session_exercise_id, set_number, weight_kg, reps, done)
  values (own_exercise, 1, 60, 8, true);

  -- The database sets owners and timestamps.
  begin
    update public.workout_sessions set started_at = now() - interval '1 day' where id = own_session;
    raise exception 'FAIL: a1 changed started_at';
  exception when insufficient_privilege then null;
  end;

  -- A finished session is locked: no reopening, no new or changed sets.
  update public.workout_sessions
  set ended_at = now(), duration_seconds = 60, rpe = 7
  where id = own_session;
  begin
    update public.workout_sessions set ended_at = null, duration_seconds = null where id = own_session;
    raise exception 'FAIL: a1 reopened a finished session';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.workout_sessions set rpe = 3 where id = own_session;
    raise exception 'FAIL: a1 changed a finished session';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.sets (session_exercise_id, set_number, reps) values (own_exercise, 2, 5);
    raise exception 'FAIL: a1 added a set to a finished session';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.sets set reps = 12 where session_exercise_id = own_exercise;
    raise exception 'FAIL: a1 changed a set in a finished session';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.session_exercises (session_id, exercise_id, position) values (own_session, '0025', 1);
    raise exception 'FAIL: a1 added an exercise to a finished session';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 11. Outsider sees no workouts and cannot start one.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.workout_sessions;
  if n <> 0 then raise exception 'FAIL: outsider sees % sessions', n; end if;
  begin
    insert into public.workout_sessions (type, date) values ('gym', current_date);
    raise exception 'FAIL: outsider started a session';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 12. Planning: the partner (e5) has a program with targets and a template day, a routine
--     with an exercise and a planned session. a1 must not see, change or reference them.
insert into public.programs (id, user_id, name, is_active)
values ('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-0000000000e5', 'Partner plan', true);
insert into public.weekly_targets (program_id, user_id)
values ('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-0000000000e5');
insert into public.routines (id, user_id, name, type)
values ('00000000-0000-4000-8000-00000000f002', '00000000-0000-4000-8000-0000000000e5', 'Partner push', 'gym');
insert into public.routine_exercises (id, routine_id, user_id, exercise_id, position, target_sets, target_reps)
values ('00000000-0000-4000-8000-00000000f004', '00000000-0000-4000-8000-00000000f002',
  '00000000-0000-4000-8000-0000000000e5', '0025', 0, 3, 8);
insert into public.weekly_template_days (program_id, user_id, weekday, type, routine_id, minutes)
values ('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-0000000000e5', 1, 'gym',
  '00000000-0000-4000-8000-00000000f002', 50);
insert into public.planned_sessions (id, user_id, date, type, routine_id, minutes)
values ('00000000-0000-4000-8000-00000000f003', '00000000-0000-4000-8000-0000000000e5', current_date,
  'gym', '00000000-0000-4000-8000-00000000f002', 50);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int; own_program uuid; second_program uuid; own_routine uuid; own_planned uuid;
  own_session uuid; rest_day uuid; later_day uuid; missed_day uuid;
begin
  select count(*) into n from public.programs;
  if n <> 0 then raise exception 'FAIL: a1 sees % programs of another user', n; end if;
  select count(*) into n from public.weekly_targets;
  if n <> 0 then raise exception 'FAIL: a1 sees % weekly targets of another user', n; end if;
  select count(*) into n from public.routines;
  if n <> 0 then raise exception 'FAIL: a1 sees % routines of another user', n; end if;
  select count(*) into n from public.routine_exercises;
  if n <> 0 then raise exception 'FAIL: a1 sees % routine exercises of another user', n; end if;
  select count(*) into n from public.weekly_template_days;
  if n <> 0 then raise exception 'FAIL: a1 sees % template days of another user', n; end if;
  select count(*) into n from public.planned_sessions;
  if n <> 0 then raise exception 'FAIL: a1 sees % planned sessions of another user', n; end if;

  update public.programs set name = 'x' where id = '00000000-0000-4000-8000-00000000f001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 renamed the partner''s program'; end if;
  delete from public.planned_sessions;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 deleted the partner''s planned sessions'; end if;
  delete from public.routines;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 deleted the partner''s routines'; end if;
  delete from public.programs;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 deleted the partner''s program'; end if;
  delete from public.routine_exercises;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 deleted the partner''s routine exercises'; end if;
  update public.weekly_targets set strength_sessions = 0;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 changed the partner''s targets'; end if;
  update public.weekly_template_days set type = null;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 changed the partner''s template'; end if;
  update public.planned_sessions set status = 'skipped';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 skipped the partner''s planned session'; end if;

  -- Activating the partner's program through the RPC.
  begin
    perform public.set_active_program('00000000-0000-4000-8000-00000000f001');
    raise exception 'FAIL: a1 activated the partner''s program';
  exception when insufficient_privilege then null;
  end;

  -- Own program, routine and plan work.
  insert into public.programs (name, is_active) values ('My plan', true) returning id into own_program;
  insert into public.programs (name) values ('Second') returning id into second_program;
  insert into public.weekly_targets (program_id) values (own_program);
  insert into public.routines (name, type) values ('Push', 'gym') returning id into own_routine;
  insert into public.routine_exercises (routine_id, exercise_id, position, target_sets, target_reps)
  values (own_routine, '0025', 0, 3, 8);
  insert into public.weekly_template_days (program_id, weekday, type, routine_id, minutes)
  values (own_program, 1, 'gym', own_routine, 50);
  insert into public.planned_sessions (date, program_id, type, routine_id, minutes)
  values (current_date, own_program, 'gym', own_routine, 50) returning id into own_planned;

  -- Exactly one active program; the RPC switches it.
  begin
    update public.programs set is_active = true where id = second_program;
    raise exception 'FAIL: a1 has two active programs';
  exception when unique_violation then null;
  end;
  perform public.set_active_program(second_program);
  select count(*) into n from public.programs where is_active;
  if n <> 1 then raise exception 'FAIL: % active programs after switching', n; end if;

  -- Targets, template days, routine exercises and plans can't hang off the partner's rows.
  begin
    insert into public.weekly_targets (program_id) values ('00000000-0000-4000-8000-00000000f001');
    raise exception 'FAIL: a1 set targets on the partner''s program';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  begin
    insert into public.weekly_template_days (program_id, weekday, type)
    values ('00000000-0000-4000-8000-00000000f001', 2, 'gym');
    raise exception 'FAIL: a1 added a template day to the partner''s program';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  begin
    insert into public.weekly_template_days (program_id, weekday, type, routine_id)
    values (own_program, 2, 'gym', '00000000-0000-4000-8000-00000000f002');
    raise exception 'FAIL: a1 used the partner''s routine in a template';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  begin
    update public.weekly_template_days set routine_id = '00000000-0000-4000-8000-00000000f002'
    where program_id = own_program;
    raise exception 'FAIL: a1 pointed a template day at the partner''s routine';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  begin
    insert into public.routine_exercises (routine_id, exercise_id, position, target_sets, target_reps)
    values ('00000000-0000-4000-8000-00000000f002', '0025', 1, 3, 8);
    raise exception 'FAIL: a1 added an exercise to the partner''s routine';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  begin
    update public.planned_sessions set routine_id = '00000000-0000-4000-8000-00000000f002'
    where id = own_planned;
    raise exception 'FAIL: a1 planned the partner''s routine';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  begin
    insert into public.planned_sessions (date, program_id, type)
    values (current_date + 1, '00000000-0000-4000-8000-00000000f001', 'gym');
    raise exception 'FAIL: a1 planned under the partner''s program';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  begin
    insert into public.planned_sessions (date, type) values (current_date + 200, 'gym');
    raise exception 'FAIL: planned session accepted 200 days ahead';
  exception when check_violation then null;
  end;

  -- Sessions can link only to the user's own routine and plan.
  begin
    insert into public.workout_sessions (type, date, routine_id)
    values ('gym', current_date, '00000000-0000-4000-8000-00000000f002');
    raise exception 'FAIL: a1 started a session from the partner''s routine';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  begin
    insert into public.workout_sessions (type, date, planned_session_id)
    values ('gym', current_date, '00000000-0000-4000-8000-00000000f003');
    raise exception 'FAIL: a1 linked a session to the partner''s plan';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;

  -- A finished session linked to a routine and plan: deleting both clears the links only.
  -- (Section 10 left a1 with a finished session, so this one is the active one.)
  insert into public.workout_sessions (type, date, routine_id, planned_session_id)
  values ('gym', current_date, own_routine, own_planned) returning id into own_session;
  update public.workout_sessions set ended_at = now(), duration_seconds = 60, rpe = 7
  where id = own_session;
  delete from public.planned_sessions where id = own_planned;
  delete from public.routines where id = own_routine;
  select count(*) into n from public.workout_sessions
  where id = own_session and routine_id is null and planned_session_id is null and rpe = 7;
  if n <> 1 then raise exception 'FAIL: deleting a routine or plan did not clear the session links'; end if;
  begin
    update public.workout_sessions set routine_id = null, rpe = 2 where id = own_session;
    raise exception 'FAIL: a1 changed a finished session while clearing a link';
  exception when insufficient_privilege then null;
  end;

  -- The plan functions write one transaction each and only reach the caller's rows.
  -- (Today's row was deleted above: plan today again.)
  insert into public.planned_sessions (date, program_id, type, minutes)
  values (current_date, own_program, 'gym', 50) returning id into own_planned;
  insert into public.planned_sessions (date, program_id, type)
  values (current_date + 2, own_program, null) returning id into rest_day;
  insert into public.planned_sessions (date, program_id, type, minutes)
  values (current_date + 3, own_program, 'gym', 50) returning id into later_day;
  perform public.apply_swap(own_planned, 'boxing', null, null, 30::smallint, 'gym_busy',
    rest_day, jsonb_build_array(jsonb_build_object('id', later_day, 'family', 'push', 'pct', 70)));
  select count(*) into n from public.planned_sessions
  where id = own_planned and type = 'boxing' and source = 'swapped'
    and swapped_from ->> 'type' = 'gym' and (swapped_from ->> 'moved_to')::date = current_date + 2;
  if n <> 1 then raise exception 'FAIL: apply_swap did not swap the day'; end if;
  select count(*) into n from public.planned_sessions
  where id = rest_day and type = 'gym' and source = 'moved';
  if n <> 1 then raise exception 'FAIL: apply_swap did not move the session'; end if;
  select count(*) into n from public.planned_sessions
  where id = later_day and lighten_family = 'push' and lighten_pct = 70 and source = 'edited';
  if n <> 1 then raise exception 'FAIL: apply_swap did not save the lighter day as edited'; end if;
  begin
    perform public.apply_swap('00000000-0000-4000-8000-00000000f003', 'boxing');
    raise exception 'FAIL: a1 swapped the partner''s planned day';
  exception when no_data_found then null;
  end;
  begin
    perform public.apply_swap(later_day, null, null, null, null, null,
      '00000000-0000-4000-8000-00000000f003');
    raise exception 'FAIL: a1 moved a session onto the partner''s day';
  exception when no_data_found then null;
  end;
  -- Today already has a workout (section 10), so a missed day can't move onto it.
  insert into public.planned_sessions (date, program_id, type, minutes)
  values (current_date - 1, own_program, 'gym', 50) returning id into missed_day;
  begin
    perform public.move_missed_to_today(missed_day, current_date);
    raise exception 'FAIL: a missed day moved onto a day already trained';
  exception when object_not_in_prerequisite_state then null;
  end;
  begin
    perform public.move_missed_to_today('00000000-0000-4000-8000-00000000f003', current_date + 1);
    raise exception 'FAIL: a1 moved the partner''s planned day';
  exception when no_data_found then null;
  end;

  -- A day with its own session ("today" is passed in, so use untrained future days):
  -- the move needs a choice; moving it to a free day or replacing it keeps it on record.
  insert into public.planned_sessions (date, program_id, type, minutes) values
    (current_date + 4, own_program, 'boxing', 30),
    (current_date + 5, own_program, 'gym', 50),
    (current_date + 7, own_program, null, null),
    (current_date + 8, own_program, 'boxing', 30),
    (current_date + 9, own_program, 'gym', 50);
  select id into missed_day from public.planned_sessions where date = current_date + 4;
  begin
    perform public.move_missed_to_today(missed_day, current_date + 5);
    raise exception 'FAIL: a move replaced a planned session without a choice';
  exception when object_in_use then null;
  end;
  perform public.move_missed_to_today(missed_day, current_date + 5,
    (select id from public.planned_sessions where date = current_date + 7));
  select count(*) into n from public.planned_sessions
  where date = current_date + 5 and type = 'boxing' and source = 'moved'
    and swapped_from ->> 'type' = 'gym'
    and (swapped_from ->> 'moved_to')::date = current_date + 7
    and (swapped_from ->> 'moved_from')::date = current_date + 4;
  if n <> 1 then raise exception 'FAIL: the missed session did not take the day'; end if;
  select count(*) into n from public.planned_sessions
  where date = current_date + 7 and type = 'gym' and source = 'moved'
    and (swapped_from ->> 'moved_from')::date = current_date + 5;
  if n <> 1 then raise exception 'FAIL: the day''s own session did not move'; end if;
  select count(*) into n from public.planned_sessions
  where id = missed_day and status = 'moved' and missed_handled_at is not null;
  if n <> 1 then raise exception 'FAIL: the missed day was not marked moved'; end if;

  select id into missed_day from public.planned_sessions where date = current_date + 8;
  perform public.move_missed_to_today(missed_day, current_date + 9, null, true);
  select count(*) into n from public.planned_sessions
  where date = current_date + 9 and type = 'boxing'
    and swapped_from ->> 'type' = 'gym' and swapped_from ->> 'moved_to' is null;
  if n <> 1 then raise exception 'FAIL: replacing did not keep the old session on record'; end if;

  begin
    perform public.move_routine_exercise('00000000-0000-4000-8000-00000000f004', 'up');
    raise exception 'FAIL: a1 reordered the partner''s routine';
  exception when no_data_found then null;
  end;
  perform public.remove_routine_exercise('00000000-0000-4000-8000-00000000f004');

  -- Owners and ids come from the database.
  begin
    update public.planned_sessions set user_id = '00000000-0000-4000-8000-0000000000e5';
    raise exception 'FAIL: a1 changed a planned session owner';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 12a. The partner's routine exercise survived a1's remove_routine_exercise call.
do $$
begin
  if not exists (
    select 1 from public.routine_exercises where id = '00000000-0000-4000-8000-00000000f004'
  ) then
    raise exception 'FAIL: a1 removed the partner''s routine exercise';
  end if;
end $$;

-- 12b. The finished-session lock itself (as the table owner, past the column grants):
--      only clearing a link is allowed, nothing else.
do $$
declare finished_id uuid;
begin
  select id into finished_id from public.workout_sessions
  where user_id = '00000000-0000-4000-8000-0000000000a1' and ended_at is not null limit 1;
  if finished_id is null then raise exception 'FAIL: no finished session to test the lock'; end if;
  begin
    update public.workout_sessions set routine_id = null, rpe = 2 where id = finished_id;
    raise exception 'FAIL: the lock let a finished session change with a link';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.workout_sessions set planned_session_id = gen_random_uuid() where id = finished_id;
    raise exception 'FAIL: the lock let a finished session gain a link';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
end $$;

-- 13. Outsider sees no planning rows and cannot create a program.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.programs;
  if n <> 0 then raise exception 'FAIL: outsider sees % programs', n; end if;
  select count(*) into n from public.planned_sessions;
  if n <> 0 then raise exception 'FAIL: outsider sees % planned sessions', n; end if;
  begin
    insert into public.programs (name) values ('Sneaky');
    raise exception 'FAIL: outsider created a program';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.routines (name, type) values ('Sneaky', 'gym');
    raise exception 'FAIL: outsider created a routine';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 14. Body and food (Phase 3a): the partner (e5) has a weigh-in, a check-in, a meal with an
--     item, a saved meal with an item and a flagged day; a1 must not see or touch them.
insert into public.profiles (user_id, display_name)
values ('00000000-0000-4000-8000-0000000000e5', 'Partner');
insert into public.weigh_ins (id, user_id, date, weight_kg)
values ('00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-0000000000e5', current_date, 70);
insert into public.target_checkins (user_id, date, kind, delta_kcal, answer)
values ('00000000-0000-4000-8000-0000000000e5', current_date, 'stall', -150, 'accepted');
insert into public.meals (id, user_id, date, meal_type, source)
values ('00000000-0000-4000-8000-00000000c002', '00000000-0000-4000-8000-0000000000e5', current_date, 'lunch', 'manual');
insert into public.meal_items (id, meal_id, user_id, position, name, grams, kcal_per_100g,
  protein_per_100g, carbs_per_100g, fat_per_100g)
values ('00000000-0000-4000-8000-00000000c003', '00000000-0000-4000-8000-00000000c002',
  '00000000-0000-4000-8000-0000000000e5', 0, 'Partner rice', 200, 130, 2.7, 28, 0.3);
insert into public.saved_meals (id, user_id, name)
values ('00000000-0000-4000-8000-00000000c004', '00000000-0000-4000-8000-0000000000e5', 'Partner shake');
insert into public.saved_meal_items (saved_meal_id, user_id, position, name, grams,
  kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g)
values ('00000000-0000-4000-8000-00000000c004', '00000000-0000-4000-8000-0000000000e5', 0,
  'Whey', 30, 400, 80, 8, 6);
insert into public.food_days (user_id, date, not_fully_logged)
values ('00000000-0000-4000-8000-0000000000e5', current_date, true);

-- Generated totals match the grams.
do $$
declare v numeric;
begin
  select kcal into v from public.meal_items where id = '00000000-0000-4000-8000-00000000c003';
  if v <> 260 then raise exception 'FAIL: generated kcal is % (expected 260)', v; end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  n int;
  own_meal uuid;
  own_item uuid;
  own_saved uuid;
begin
  select count(*) into n from public.weigh_ins;
  if n <> 0 then raise exception 'FAIL: a1 sees % partner weigh-ins', n; end if;
  select count(*) into n from public.target_checkins;
  if n <> 0 then raise exception 'FAIL: a1 sees % partner check-ins', n; end if;
  select count(*) into n from public.meals;
  if n <> 0 then raise exception 'FAIL: a1 sees % partner meals', n; end if;
  select count(*) into n from public.meal_items;
  if n <> 0 then raise exception 'FAIL: a1 sees % partner meal items', n; end if;
  select count(*) into n from public.saved_meals;
  if n <> 0 then raise exception 'FAIL: a1 sees % partner saved meals', n; end if;
  select count(*) into n from public.saved_meal_items;
  if n <> 0 then raise exception 'FAIL: a1 sees % partner saved items', n; end if;
  select count(*) into n from public.food_days;
  if n <> 0 then raise exception 'FAIL: a1 sees % partner food days', n; end if;

  update public.meal_items set grams = 1 where id = '00000000-0000-4000-8000-00000000c003';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 changed a partner meal item'; end if;
  delete from public.meals where id = '00000000-0000-4000-8000-00000000c002';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 deleted a partner meal'; end if;
  delete from public.weigh_ins where id = '00000000-0000-4000-8000-00000000c001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 deleted a partner weigh-in'; end if;
  update public.food_days set not_fully_logged = false;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 changed a partner food day'; end if;

  -- Writes in another user's name or under their rows are refused.
  begin
    insert into public.weigh_ins (user_id, date, weight_kg)
    values ('00000000-0000-4000-8000-0000000000e5', current_date - 1, 71);
    raise exception 'FAIL: a1 logged a weigh-in for the partner';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.meal_items (meal_id, position, name, grams, kcal_per_100g,
      protein_per_100g, carbs_per_100g, fat_per_100g)
    values ('00000000-0000-4000-8000-00000000c002', 1, 'planted', 100, 100, 1, 1, 1);
    raise exception 'FAIL: a1 added an item to the partner''s meal';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  begin
    insert into public.saved_meal_items (saved_meal_id, position, name, grams, kcal_per_100g,
      protein_per_100g, carbs_per_100g, fat_per_100g)
    values ('00000000-0000-4000-8000-00000000c004', 1, 'planted', 100, 100, 1, 1, 1);
    raise exception 'FAIL: a1 added an item to the partner''s saved meal';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  begin
    perform public.log_saved_meal('00000000-0000-4000-8000-00000000c004', current_date, 'lunch');
    raise exception 'FAIL: a1 logged the partner''s saved meal';
  exception when no_data_found then null;
  end;
  begin
    perform public.delete_meal_item('00000000-0000-4000-8000-00000000c003');
    raise exception 'FAIL: a1 deleted the partner''s meal item';
  exception when no_data_found then null;
  end;

  -- Own writes work through the functions; totals are generated, not writable.
  own_meal := public.log_meal(current_date, 'lunch', null, 'manual', false,
    '[{"name":"Rice","grams":200,"kcal_per_100g":130,"protein_per_100g":2.7,"carbs_per_100g":28,"fat_per_100g":0.3},
      {"name":"Chicken","grams":150,"kcal_per_100g":165,"protein_per_100g":31,"carbs_per_100g":0,"fat_per_100g":3.6}]');
  select sum(kcal) into n from public.meal_items where meal_id = own_meal;
  if n <> 508 then raise exception 'FAIL: logged meal totals % kcal (expected 507.5 → 508)', n; end if;
  begin
    update public.meal_items set kcal = 1 where meal_id = own_meal;
    raise exception 'FAIL: a1 wrote a generated total';
  exception when insufficient_privilege or generated_always then null;
  end;
  begin
    perform public.log_meal(current_date, 'lunch', null, 'manual', false, '[]');
    raise exception 'FAIL: a meal without items was logged';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.log_meal(current_date - 40, 'lunch', null, 'manual', false,
      '[{"name":"Old","grams":100,"kcal_per_100g":100,"protein_per_100g":1,"carbs_per_100g":1,"fat_per_100g":1}]');
    raise exception 'FAIL: a meal 40 days back was logged';
  exception when check_violation then null;
  end;
  begin
    perform public.log_meal(current_date, 'brunch', null, 'manual', false,
      '[{"name":"X","grams":100,"kcal_per_100g":100,"protein_per_100g":1,"carbs_per_100g":1,"fat_per_100g":1}]');
    raise exception 'FAIL: an unknown meal type was accepted';
  exception when check_violation then null;
  end;
  begin
    perform public.log_meal(current_date, 'lunch', null, 'manual', false,
      '[{"name":"X","grams":100,"kcal_per_100g":1000,"protein_per_100g":1,"carbs_per_100g":1,"fat_per_100g":1}]');
    raise exception 'FAIL: 1000 kcal per 100 g was accepted';
  exception when check_violation or numeric_value_out_of_range then null;
  end;

  -- Deleting the last item removes its meal.
  select id into own_item from public.meal_items where meal_id = own_meal and position = 0;
  perform public.delete_meal_item(own_item);
  select count(*) into n from public.meals where id = own_meal;
  if n <> 1 then raise exception 'FAIL: the meal went with its first item'; end if;
  select id into own_item from public.meal_items where meal_id = own_meal;
  perform public.delete_meal_item(own_item);
  select count(*) into n from public.meals where id = own_meal;
  if n <> 0 then raise exception 'FAIL: an empty meal was left behind'; end if;

  own_saved := public.save_meal_template('Shake',
    '[{"name":"Whey","grams":30,"kcal_per_100g":400,"protein_per_100g":80,"carbs_per_100g":8,"fat_per_100g":6}]');
  own_meal := public.log_saved_meal(own_saved, current_date, 'snack');
  select count(*) into n from public.meals m join public.meal_items i on i.meal_id = m.id
  where m.id = own_meal and m.source = 'saved' and m.name = 'Shake' and i.protein_g = 24;
  if n <> 1 then raise exception 'FAIL: log_saved_meal did not copy the saved meal'; end if;

  begin
    insert into public.weigh_ins (date, weight_kg) values (current_date + 3, 80);
    raise exception 'FAIL: a weigh-in 3 days ahead was accepted';
  exception when check_violation then null;
  end;
  insert into public.weigh_ins (date, weight_kg) values (current_date, 80);
  begin
    update public.weigh_ins set user_id = '00000000-0000-4000-8000-0000000000e5';
    raise exception 'FAIL: a1 changed a weigh-in owner';
  exception when insufficient_privilege then null;
  end;

  -- Profile goal fields are checked.
  begin
    update public.profiles set qualities = array['strong', 'invisible']
    where user_id = '00000000-0000-4000-8000-0000000000a1';
    raise exception 'FAIL: an unknown quality was accepted';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set deficit_kcal = 900
    where user_id = '00000000-0000-4000-8000-0000000000a1';
    raise exception 'FAIL: a 900 kcal deficit was accepted';
  exception when check_violation then null;
  end;

  -- The check-in answer moves only the caller's own adjustment.
  perform public.answer_target_checkin(current_date, 'stall', (-150)::smallint, true);
  select count(*) into n from public.profiles
  where user_id = '00000000-0000-4000-8000-0000000000a1' and calorie_adjustment_kcal = -150;
  if n <> 1 then raise exception 'FAIL: the accepted check-in did not adjust the target'; end if;
  begin
    perform public.answer_target_checkin(current_date, 'stall', (-150)::smallint, true);
    raise exception 'FAIL: a second check-in answer on the same day was accepted';
  exception when unique_violation then null;
  end;
  select count(*) into n from public.profiles
  where user_id = '00000000-0000-4000-8000-0000000000a1' and calorie_adjustment_kcal = -150;
  if n <> 1 then raise exception 'FAIL: a repeated check-in answer moved the target again'; end if;
  begin
    update public.target_checkins set answer = 'declined';
    raise exception 'FAIL: a1 rewrote a check-in';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 14a. The partner's rows survived, and their adjustment didn't move.
do $$
begin
  if not exists (select 1 from public.meal_items where id = '00000000-0000-4000-8000-00000000c003') then
    raise exception 'FAIL: the partner''s meal item is gone';
  end if;
  if (select calorie_adjustment_kcal from public.profiles
      where user_id = '00000000-0000-4000-8000-0000000000e5') <> 0 then
    raise exception 'FAIL: a1''s check-in moved the partner''s adjustment';
  end if;
end $$;

-- 15. Outsider sees no body or food rows and cannot log.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.meals;
  if n <> 0 then raise exception 'FAIL: outsider sees % meals', n; end if;
  select count(*) into n from public.weigh_ins;
  if n <> 0 then raise exception 'FAIL: outsider sees % weigh-ins', n; end if;
  begin
    perform public.log_meal(current_date, 'lunch', null, 'manual', false,
      '[{"name":"X","grams":100,"kcal_per_100g":100,"protein_per_100g":1,"carbs_per_100g":1,"fat_per_100g":1}]');
    raise exception 'FAIL: outsider logged a meal';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.weigh_ins (date, weight_kg) values (current_date, 80);
    raise exception 'FAIL: outsider logged a weigh-in';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 16. Food scans (Phase 3b): the partner (e5) has a scan; a1 can't see or change it, can't
--     link it to a meal, and can't delete or backdate its own scans (the limit counts them).
insert into public.food_scans (id, user_id, kind, prompt_version, model, status)
values ('00000000-0000-4000-8000-00000000d001', '00000000-0000-4000-8000-0000000000e5',
  'photo', 'food_scan.v1', 'test-model', 'ok');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  n int;
  own_scan uuid;
  first_scan uuid;
  old_timezone text;
begin
  select count(*) into n from public.food_scans;
  if n <> 0 then raise exception 'FAIL: a1 sees % partner scans', n; end if;

  update public.food_scans set status = 'failed' where id = '00000000-0000-4000-8000-00000000d001';
  begin
    perform public.finish_food_scan('00000000-0000-4000-8000-00000000d001', 'failed', null, null,
      0, 0, 0, 0, 0);
    raise exception 'FAIL: a1 finished the partner''s scan';
  exception when no_data_found then null;
  end;
  begin
    perform public.log_meal(current_date, 'lunch', null, 'photo', true,
      '[{"name":"X","grams":100,"kcal_per_100g":100,"protein_per_100g":1,"carbs_per_100g":1,"fat_per_100g":1}]',
      '00000000-0000-4000-8000-00000000d001');
    raise exception 'FAIL: a1 linked a meal to the partner''s scan';
  exception when insufficient_privilege then null;
  end;

  -- Own scans: the limit counts every started scan; HS429 once it is reached.
  first_scan := public.start_food_scan('photo', 'food_scan.v1', 'test-model', 2);
  own_scan := public.start_food_scan('text', 'food_scan.v1', 'test-model', 2);
  begin
    perform public.start_food_scan('label', 'food_scan.v1', 'test-model', 2);
    raise exception 'FAIL: a third scan passed a limit of 2';
  exception when sqlstate 'HS429' then null;
  end;

  -- The window is the last 24 hours, so moving the profile to another time zone (a new
  -- calendar day) doesn't open a fresh allowance, and the scan time can't be backdated.
  select timezone into old_timezone from public.profiles
  where user_id = '00000000-0000-4000-8000-0000000000a1';
  update public.profiles set timezone = 'Pacific/Kiritimati'
  where user_id = '00000000-0000-4000-8000-0000000000a1';
  begin
    perform public.start_food_scan('label', 'food_scan.v1', 'test-model', 2);
    raise exception 'FAIL: a time zone change reset the scan limit';
  exception when sqlstate 'HS429' then null;
  end;
  -- Scanning never reads the time zone: even a zone Postgres doesn't know can't break it.
  update public.profiles set timezone = 'Not/AZone'
  where user_id = '00000000-0000-4000-8000-0000000000a1';
  perform public.finish_food_scan(public.start_food_scan('text', 'food_scan.v1', 'test-model', 3),
    'failed', 'no_food', null, 0, 0, 0, 0, 0);
  update public.profiles set timezone = old_timezone
  where user_id = '00000000-0000-4000-8000-0000000000a1';
  begin
    update public.food_scans set created_at = now() - interval '2 days' where id = first_scan;
    raise exception 'FAIL: a1 backdated a scan';
  exception when insufficient_privilege then null;
  end;

  -- A started scan can't be linked; a finished ok one can, once finished it stays finished.
  begin
    perform public.log_meal(current_date, 'lunch', null, 'photo', true,
      '[{"name":"X","grams":100,"kcal_per_100g":100,"protein_per_100g":1,"carbs_per_100g":1,"fat_per_100g":1}]',
      own_scan);
    raise exception 'FAIL: a meal linked to an unfinished scan';
  exception when insufficient_privilege then null;
  end;
  perform public.finish_food_scan(own_scan, 'ok', null, '[]', 10, 20, 0, 0, 1500);
  perform public.log_meal(current_date, 'lunch', null, 'text', true,
    '[{"name":"X","grams":100,"kcal_per_100g":100,"protein_per_100g":1,"carbs_per_100g":1,"fat_per_100g":1}]',
    own_scan);
  begin
    perform public.finish_food_scan(own_scan, 'failed', 'x', null, 0, 0, 0, 0, 0);
    raise exception 'FAIL: a finished scan was finished again';
  exception when no_data_found then null;
  end;

  begin
    delete from public.food_scans where id = first_scan;
    raise exception 'FAIL: a1 deleted a scan';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$
declare s text;
begin
  select status into s from public.food_scans where id = '00000000-0000-4000-8000-00000000d001';
  if s <> 'ok' then raise exception 'FAIL: the partner''s scan changed to %', s; end if;
end $$;

-- 17. Outsider can't start a scan.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
begin
  begin
    perform public.start_food_scan('photo', 'food_scan.v1', 'test-model', 30);
    raise exception 'FAIL: outsider started a scan';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 18. Follow-along (user_videos, video_id): the partner's (e5) videos stay theirs; video
--     ids are format-checked and only allowed on follow-along rows.
insert into public.user_videos (id, user_id, video_id, title, minutes, kind, level)
values ('00000000-0000-4000-8000-00000000e001', '00000000-0000-4000-8000-0000000000e5',
  'abcdefghijk', 'Partner flow', 20, 'yoga', 'beginner');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.user_videos;
  if n <> 0 then raise exception 'FAIL: a1 sees % partner videos', n; end if;
  update public.user_videos set minutes = 1 where id = '00000000-0000-4000-8000-00000000e001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 changed a partner video'; end if;
  delete from public.user_videos where id = '00000000-0000-4000-8000-00000000e001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 deleted a partner video'; end if;
  begin
    insert into public.user_videos (user_id, video_id, title, minutes, kind, level)
    values ('00000000-0000-4000-8000-0000000000e5', 'bcdefghijkl', 'planted', 10, 'yoga', 'beginner');
    raise exception 'FAIL: a1 added a video for the partner';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.user_videos set title = 'x';
    raise exception 'FAIL: a1 could update a video title';
  exception when insufficient_privilege then null;
  end;

  insert into public.user_videos (video_id, title, minutes, kind, level, tags)
  values ('cdefghijklm', 'Own flow', 15, 'mobility', 'intermediate', '{hips,for_lifters}');
  begin
    insert into public.user_videos (video_id, title, minutes, kind, level)
    values ('not a video', 'Bad id', 15, 'yoga', 'beginner');
    raise exception 'FAIL: a malformed video id was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.user_videos (video_id, title, minutes, kind, level, tags)
    values ('defghijklmn', 'Bad tag', 15, 'yoga', 'beginner', '{arms}');
    raise exception 'FAIL: an unknown tag was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.workout_sessions (type, date, video_id)
    values ('mobility', current_date, 'cdefghijklm');
    raise exception 'FAIL: a video on a non-follow-along session was accepted';
  exception when check_violation then null;
  end;
end $$;
reset role;

-- 19. Life (GTD): the partner (e5) has a project, a tag, a tagged task and a note; a1 must not
--     see or change them, and can't link its own rows to them (composite foreign keys).
insert into public.life_projects (id, user_id, name)
values ('00000000-0000-4000-8000-0000000016a1', '00000000-0000-4000-8000-0000000000e5', 'Partner project');
insert into public.life_tags (id, user_id, name)
values ('00000000-0000-4000-8000-0000000016a2', '00000000-0000-4000-8000-0000000000e5', 'phone');
insert into public.life_tasks (id, user_id, title, list, project_id)
values ('00000000-0000-4000-8000-0000000016a3', '00000000-0000-4000-8000-0000000000e5', 'Partner task', 'next', '00000000-0000-4000-8000-0000000016a1');
insert into public.life_task_tags (task_id, tag_id, user_id)
values ('00000000-0000-4000-8000-0000000016a3', '00000000-0000-4000-8000-0000000016a2', '00000000-0000-4000-8000-0000000000e5');
insert into public.life_notes (id, user_id, title, body)
values ('00000000-0000-4000-8000-0000000016a4', '00000000-0000-4000-8000-0000000000e5', 'Partner note', 'private');
insert into public.life_note_tags (note_id, tag_id, user_id)
values ('00000000-0000-4000-8000-0000000016a4', '00000000-0000-4000-8000-0000000016a2', '00000000-0000-4000-8000-0000000000e5');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int; own_task uuid; own_tag uuid; own_note uuid;
begin
  select count(*) into n from public.life_projects;
  if n <> 0 then raise exception 'FAIL: a1 sees % life projects of another user', n; end if;
  select count(*) into n from public.life_tags;
  if n <> 0 then raise exception 'FAIL: a1 sees % life tags of another user', n; end if;
  select count(*) into n from public.life_tasks;
  if n <> 0 then raise exception 'FAIL: a1 sees % life tasks of another user', n; end if;
  select count(*) into n from public.life_task_tags;
  if n <> 0 then raise exception 'FAIL: a1 sees % life task tags of another user', n; end if;
  select count(*) into n from public.life_notes;
  if n <> 0 then raise exception 'FAIL: a1 sees % life notes of another user', n; end if;
  select count(*) into n from public.life_note_tags;
  if n <> 0 then raise exception 'FAIL: a1 sees % life note tags of another user', n; end if;

  update public.life_tasks set completed_at = now() where id = '00000000-0000-4000-8000-0000000016a3';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 completed the partner''s task'; end if;
  update public.life_projects set name = 'mine' where id = '00000000-0000-4000-8000-0000000016a1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 renamed the partner''s project'; end if;
  update public.life_notes set body = 'mine' where id = '00000000-0000-4000-8000-0000000016a4';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 edited the partner''s note'; end if;
  delete from public.life_task_tags where task_id = '00000000-0000-4000-8000-0000000016a3';
  delete from public.life_note_tags where note_id = '00000000-0000-4000-8000-0000000016a4';
  delete from public.life_tasks where id = '00000000-0000-4000-8000-0000000016a3';
  delete from public.life_notes where id = '00000000-0000-4000-8000-0000000016a4';
  delete from public.life_tags where id = '00000000-0000-4000-8000-0000000016a2';
  delete from public.life_projects where id = '00000000-0000-4000-8000-0000000016a1';

  -- a1's own rows work.
  insert into public.life_tasks (title) values ('Own task') returning id into own_task;
  insert into public.life_tags (name) values ('computer') returning id into own_tag;
  insert into public.life_task_tags (task_id, tag_id) values (own_task, own_tag);
  insert into public.life_notes (title) values ('Own note') returning id into own_note;
  insert into public.life_note_tags (note_id, tag_id) values (own_note, own_tag);

  -- Rows in the partner's name: refused by the column grant (user_id isn't insertable),
  -- before the policy's user_id check would run.
  begin
    insert into public.life_tasks (user_id, title)
    values ('00000000-0000-4000-8000-0000000000e5', 'planted');
    raise exception 'FAIL: a1 created a task for the partner';
  exception when insufficient_privilege then null;
  end;

  -- Links to the partner's project, tag, task or note.
  begin
    insert into public.life_tasks (title, project_id) values ('x', '00000000-0000-4000-8000-0000000016a1');
    raise exception 'FAIL: a1 put a task in the partner''s project';
  exception when foreign_key_violation then null;
  end;
  begin
    update public.life_tasks set project_id = '00000000-0000-4000-8000-0000000016a1' where id = own_task;
    raise exception 'FAIL: a1 moved a task into the partner''s project';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.life_notes (title, project_id) values ('x', '00000000-0000-4000-8000-0000000016a1');
    raise exception 'FAIL: a1 put a note in the partner''s project';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.life_task_tags (task_id, tag_id) values (own_task, '00000000-0000-4000-8000-0000000016a2');
    raise exception 'FAIL: a1 used the partner''s tag';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.life_task_tags (task_id, tag_id) values ('00000000-0000-4000-8000-0000000016a3', own_tag);
    raise exception 'FAIL: a1 tagged the partner''s task';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.life_note_tags (note_id, tag_id) values ('00000000-0000-4000-8000-0000000016a4', own_tag);
    raise exception 'FAIL: a1 tagged the partner''s note';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.life_note_tags (note_id, tag_id) values (own_note, '00000000-0000-4000-8000-0000000016a2');
    raise exception 'FAIL: a1 put the partner''s tag on its note';
  exception when foreign_key_violation then null;
  end;

  -- Columns only the database (or its functions) set.
  begin
    insert into public.life_tasks (title, source) values ('x', 'shortcut');
    raise exception 'FAIL: a1 set a task''s source';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.life_tasks set repeated_from = own_task where id = own_task;
    raise exception 'FAIL: a1 set repeated_from';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.life_tasks set created_at = now() - interval '1 year' where id = own_task;
    raise exception 'FAIL: a1 rewrote a task''s created_at';
  exception when insufficient_privilege then null;
  end;

  -- Field rules: scheduled needs a date; repeat fields match their kind; top 3 is per day.
  begin
    insert into public.life_tasks (title, list) values ('x', 'scheduled');
    raise exception 'FAIL: a scheduled task without show_from was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.life_tasks (title, repeat_kind) values ('x', 'weekly');
    raise exception 'FAIL: a weekly repeat without weekdays was accepted';
  exception when check_violation then null;
  end;
  insert into public.life_tasks (title, list, top3_rank, top3_date) values ('Top one', 'next', 1, current_date);
  begin
    insert into public.life_tasks (title, list, top3_rank, top3_date) values ('Top two', 'next', 1, current_date);
    raise exception 'FAIL: two open tasks share top 3 rank 1 on one day';
  exception when unique_violation then null;
  end;
end $$;
reset role;

-- 19a. The partner's Life rows survived a1's updates and deletes.
do $$
declare n int;
begin
  select count(*) into n from public.life_tasks
  where id = '00000000-0000-4000-8000-0000000016a3' and completed_at is null;
  if n <> 1 then raise exception 'FAIL: the partner''s task changed or disappeared'; end if;
  select count(*) into n from public.life_projects where name = 'Partner project';
  if n <> 1 then raise exception 'FAIL: the partner''s project changed or disappeared'; end if;
  select count(*) into n from public.life_task_tags where task_id = '00000000-0000-4000-8000-0000000016a3';
  if n <> 1 then raise exception 'FAIL: the partner''s task tag disappeared'; end if;
  select count(*) into n from public.life_notes where body = 'private';
  if n <> 1 then raise exception 'FAIL: the partner''s note changed or disappeared'; end if;
  select count(*) into n from public.life_tags where id = '00000000-0000-4000-8000-0000000016a2';
  if n <> 1 then raise exception 'FAIL: the partner''s tag disappeared'; end if;
  select count(*) into n from public.life_note_tags where note_id = '00000000-0000-4000-8000-0000000016a4';
  if n <> 1 then raise exception 'FAIL: the partner''s note tag disappeared'; end if;
end $$;

-- 20. Outsider and anon: no Life rows, no writes.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.life_tasks;
  if n <> 0 then raise exception 'FAIL: outsider sees % life tasks', n; end if;
  select count(*) into n from public.life_notes;
  if n <> 0 then raise exception 'FAIL: outsider sees % life notes', n; end if;
  begin
    insert into public.life_tasks (title) values ('x');
    raise exception 'FAIL: outsider created a task';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.life_projects (name) values ('x');
    raise exception 'FAIL: outsider created a project';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role anon;
do $$
begin
  begin
    perform 1 from public.life_tasks;
    raise exception 'FAIL: anon can query life_tasks';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.life_notes;
    raise exception 'FAIL: anon can query life_notes';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 21. Life capture tokens (L3): own tokens only, the hash is never readable, revoking is
--     one-way; life_capture_with_token runs only as anon, caps sizes and answers generically.
insert into public.life_capture_tokens (id, user_id, name, token_hash)
values
  ('00000000-0000-4000-8000-0000000017a1', '00000000-0000-4000-8000-0000000000a1', 'a1 phone',
   encode(sha256(convert_to('a1-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'UTF8')), 'hex')),
  ('00000000-0000-4000-8000-0000000017a2', '00000000-0000-4000-8000-0000000000e5', 'partner phone',
   encode(sha256(convert_to('e5-token-eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', 'UTF8')), 'hex')),
  ('00000000-0000-4000-8000-0000000017a3', '00000000-0000-4000-8000-0000000000b2', 'outsider phone',
   encode(sha256(convert_to('b2-token-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 'UTF8')), 'hex'));

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int; t uuid; r text;
begin
  select count(*) into n from public.life_capture_tokens;
  if n <> 1 then raise exception 'FAIL: a1 sees % capture tokens, expected its own 1', n; end if;
  begin
    perform token_hash from public.life_capture_tokens;
    raise exception 'FAIL: a1 can read token hashes';
  exception when insufficient_privilege then null;
  end;

  update public.life_capture_tokens set revoked_at = now()
  where id = '00000000-0000-4000-8000-0000000017a2';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 revoked the partner''s token'; end if;

  insert into public.life_capture_tokens (name, token_hash)
  values ('second', repeat('a', 64)) returning id into t;
  begin
    update public.life_capture_tokens set name = 'renamed' where id = t;
    raise exception 'FAIL: a1 renamed a token';
  exception when insufficient_privilege then null;
  end;
  update public.life_capture_tokens set revoked_at = now() where id = t;
  -- A revoked token is out of reach of the update policy: no change, no error.
  update public.life_capture_tokens set revoked_at = null where id = t;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 un-revoked a token'; end if;
  update public.life_capture_tokens set revoked_at = now() - interval '1 day' where id = t;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 changed a revoked token'; end if;

  -- At most 5 active tokens (a1 has 1 active now).
  insert into public.life_capture_tokens (name, token_hash)
  select 'extra ' || g, repeat(to_hex(g), 64 / char_length(to_hex(g)))
  from generate_series(11, 14) g;
  begin
    insert into public.life_capture_tokens (name, token_hash) values ('sixth', repeat('f', 64));
    raise exception 'FAIL: a1 made a sixth active token';
  exception when check_violation then null;
  end;

  begin
    r := public.life_capture_with_token(encode(sha256(convert_to('a1-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'UTF8')), 'hex'), 'x');
    raise exception 'FAIL: authenticated can call life_capture_with_token';
  exception when insufficient_privilege then null;
  end;

  -- Waiting's start is kept by the database.
  insert into public.life_tasks (title, list) values ('Wait for it', 'waiting') returning id into t;
  select count(*) into n from public.life_tasks where id = t and waiting_since is not null;
  if n <> 1 then raise exception 'FAIL: waiting_since not set on a new Waiting task'; end if;
  update public.life_tasks set list = 'next' where id = t;
  select count(*) into n from public.life_tasks where id = t and waiting_since is null;
  if n <> 1 then raise exception 'FAIL: waiting_since kept after leaving Waiting'; end if;
  begin
    update public.life_tasks set waiting_since = now() where id = t;
    raise exception 'FAIL: a1 set waiting_since';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role service_role;
do $$
declare r text;
begin
  begin
    r := public.life_capture_with_token(encode(sha256(convert_to('a1-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'UTF8')), 'hex'), 'x');
    raise exception 'FAIL: service_role can call life_capture_with_token';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role anon;
do $$
begin
  begin
    perform 1 from public.life_capture_tokens;
    raise exception 'FAIL: anon can query life_capture_tokens';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- The partner's token, revoked (as the table owner, outside the role checks).
update public.life_capture_tokens set revoked_at = now()
where id = '00000000-0000-4000-8000-0000000017a2';

-- The route calls the function as anon (publishable key); so can anyone holding that key.
set local role anon;
do $$
declare r text; i int;
begin
  r := public.life_capture_with_token(encode(sha256(convert_to('not-a-token-zzzzzzzzzzzzzzzzzzzzzzzzzzzz', 'UTF8')), 'hex'), 'x');
  if r <> 'unauthorized' then raise exception 'FAIL: unknown token gave %', r; end if;
  r := public.life_capture_with_token('not-a-hash', 'x');
  if r <> 'unauthorized' then raise exception 'FAIL: a malformed hash gave %', r; end if;
  r := public.life_capture_with_token(encode(sha256(convert_to('b2-token-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 'UTF8')), 'hex'), 'x');
  if r <> 'unauthorized' then raise exception 'FAIL: outsider''s token gave %', r; end if;
  r := public.life_capture_with_token(encode(sha256(convert_to('a1-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'UTF8')), 'hex'), '   ');
  if r <> 'invalid' then raise exception 'FAIL: empty title gave %', r; end if;
  r := public.life_capture_with_token(encode(sha256(convert_to('a1-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'UTF8')), 'hex'), repeat('x', 201));
  if r <> 'invalid' then raise exception 'FAIL: long title gave %', r; end if;
  r := public.life_capture_with_token(encode(sha256(convert_to('a1-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'UTF8')), 'hex'), 'x', repeat('x', 4001));
  if r <> 'invalid' then raise exception 'FAIL: notes over 4,000 characters gave %', r; end if;
  -- 2,100 characters but 4,200 bytes: over the 4 KB notes cap.
  r := public.life_capture_with_token(encode(sha256(convert_to('a1-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'UTF8')), 'hex'), 'x', repeat(chr(233), 2100));
  if r <> 'invalid' then raise exception 'FAIL: notes over 4 KB gave %', r; end if;

  r := public.life_capture_with_token(encode(sha256(convert_to('a1-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'UTF8')), 'hex'), ' Call mechanic ', 'about the brakes');
  if r <> 'ok' then raise exception 'FAIL: a valid capture gave %', r; end if;

  for i in 2..10 loop
    r := public.life_capture_with_token(encode(sha256(convert_to('a1-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'UTF8')), 'hex'), 'item ' || i);
    if r <> 'ok' then raise exception 'FAIL: capture % gave %', i, r; end if;
  end loop;
  r := public.life_capture_with_token(encode(sha256(convert_to('a1-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'UTF8')), 'hex'), 'one too many');
  if r <> 'rate_limited' then raise exception 'FAIL: the 11th capture in a minute gave %', r; end if;

  r := public.life_capture_with_token(encode(sha256(convert_to('e5-token-eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', 'UTF8')), 'hex'), 'x');
  if r <> 'unauthorized' then raise exception 'FAIL: revoked token gave %', r; end if;
end $$;
reset role;

-- What the anon calls wrote, checked as the table owner (anon can't read these tables).
do $$
declare n int;
begin
  select count(*) into n from public.life_tasks
  where user_id = '00000000-0000-4000-8000-0000000000a1' and title = 'Call mechanic'
    and notes = 'about the brakes' and list = 'inbox' and source = 'shortcut';
  if n <> 1 then raise exception 'FAIL: the capture did not land in a1''s inbox'; end if;
  select count(*) into n from public.life_tasks
  where user_id = '00000000-0000-4000-8000-0000000000a1' and source = 'shortcut';
  if n <> 10 then raise exception 'FAIL: % shortcut captures saved, expected 10', n; end if;
  select count(*) into n from public.life_capture_tokens
  where id = '00000000-0000-4000-8000-0000000017a1' and last_used_at is not null;
  if n <> 1 then raise exception 'FAIL: last_used_at not set'; end if;
end $$;

-- 22. Life L4: completing a repeating task makes exactly one next copy (with tags and the
--     star, never the top 3 rank); Undo removes it and restores the rank; today's top 3 is
--     set in one go; nothing reaches the partner's tasks; anon can't call any of it.
insert into public.life_tasks (id, user_id, title, list, repeat_kind)
values ('00000000-0000-4000-8000-0000000018a1', '00000000-0000-4000-8000-0000000000e5',
        'Partner repeat', 'next', 'daily');
insert into public.life_tasks (id, user_id, title, list, repeat_kind, completed_at)
values ('00000000-0000-4000-8000-0000000018a2', '00000000-0000-4000-8000-0000000000e5',
        'Partner done repeat', 'next', 'daily', now());
insert into public.life_tasks (id, user_id, title, list, repeat_kind, show_from, repeated_from)
values ('00000000-0000-4000-8000-0000000018a3', '00000000-0000-4000-8000-0000000000e5',
        'Partner copy', 'scheduled', 'daily', current_date + 1,
        '00000000-0000-4000-8000-0000000018a2');
insert into public.life_tasks (id, user_id, title, list, repeat_kind)
values ('00000000-0000-4000-8000-0000000018b1', '00000000-0000-4000-8000-0000000000b2',
        'Outsider repeat', 'next', 'daily');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  t uuid; plain uuid; other uuid; copy uuid; tag uuid;
  done boolean; n int;
  partner constant uuid := '00000000-0000-4000-8000-0000000018a1';
begin
  insert into public.life_tags (name) values ('l4-tag') returning id into tag;
  insert into public.life_tasks (title, list, starred, due_date, repeat_kind, repeat_weekdays,
                                 top3_rank, top3_date)
  values ('Water plants', 'next', true, current_date, 'weekly', array[1, 4]::smallint[],
          2, current_date)
  returning id into t;
  insert into public.life_task_tags (task_id, tag_id) values (t, tag);

  -- The repeating date must move forward.
  begin
    perform public.life_complete_task(t, current_date, null);
    raise exception 'FAIL: completed with a next due date that is not later';
  exception when invalid_parameter_value then null;
  end;

  select c.changed, c.next_id into done, copy
  from public.life_complete_task(t, current_date + 7, null) c;
  if not done or copy is null then raise exception 'FAIL: completing made no next copy'; end if;
  select count(*) into n from public.life_tasks
  where id = copy and repeated_from = t and title = 'Water plants' and list = 'next'
    and starred and due_date = current_date + 7 and completed_at is null
    and top3_rank is null and top3_date is null
    and repeat_kind = 'weekly' and repeat_weekdays = array[1, 4]::smallint[];
  if n <> 1 then raise exception 'FAIL: the next copy is not as expected'; end if;
  select count(*) into n from public.life_task_tags where task_id = copy and tag_id = tag;
  if n <> 1 then raise exception 'FAIL: the next copy lost its tag'; end if;

  -- Completing again changes nothing and makes no second copy.
  select c.changed into done from public.life_complete_task(t, current_date + 14, null) c;
  if done then raise exception 'FAIL: a done task completed twice'; end if;
  select count(*) into n from public.life_tasks where repeated_from = t;
  if n <> 1 then raise exception 'FAIL: % copies after completing twice', n; end if;

  -- Undo: the copy goes, the task is open again with its rank for today.
  if not public.life_reopen_task(t, true) then raise exception 'FAIL: Undo did nothing'; end if;
  select count(*) into n from public.life_tasks where repeated_from = t;
  if n <> 0 then raise exception 'FAIL: Undo left the next copy'; end if;
  select count(*) into n from public.life_tasks
  where id = t and completed_at is null and top3_rank = 2 and top3_date = current_date;
  if n <> 1 then raise exception 'FAIL: Undo did not restore the task with its rank'; end if;

  -- Reopening without Undo (Show completed) keeps the copy; a taken rank is dropped.
  select c.next_id into copy from public.life_complete_task(t, current_date + 7, null) c;
  insert into public.life_tasks (title, list, top3_rank, top3_date)
  values ('Took rank 2', 'next', 2, current_date) returning id into other;
  if not public.life_reopen_task(t) then raise exception 'FAIL: reopen did nothing'; end if;
  select count(*) into n from public.life_tasks where id = copy and deleted_at is null;
  if n <> 1 then raise exception 'FAIL: reopening from Show completed removed the copy'; end if;
  select count(*) into n from public.life_tasks
  where id = t and completed_at is null and top3_rank is null and top3_date is null;
  if n <> 1 then raise exception 'FAIL: a taken rank was not dropped on reopen'; end if;

  -- A task that doesn't repeat: no next dates, no copy.
  insert into public.life_tasks (title) values ('Once') returning id into plain;
  begin
    perform public.life_complete_task(plain, current_date + 1, null);
    raise exception 'FAIL: next dates accepted for a task that does not repeat';
  exception when invalid_parameter_value then null;
  end;
  select c.changed, c.next_id into done, copy from public.life_complete_task(plain) c;
  if not done or copy is not null then raise exception 'FAIL: plain completion'; end if;

  -- The partner's task: no change, no copy, no reopen.
  select c.changed into done from public.life_complete_task(partner, null, current_date + 1) c;
  if done then raise exception 'FAIL: a1 completed the partner''s task'; end if;
  if public.life_reopen_task(partner, true) then
    raise exception 'FAIL: a1 reopened the partner''s task';
  end if;

  -- A done task can't be picked.
  begin
    perform public.life_set_top3(current_date, array[plain, other]);
    raise exception 'FAIL: a done task was ranked';
  exception when no_data_found then null;
  end;
end $$;

do $$
declare a uuid; b uuid; n int;
  partner constant uuid := '00000000-0000-4000-8000-0000000018a1';
begin
  insert into public.life_tasks (title) values ('Pick A') returning id into a;
  insert into public.life_tasks (title) values ('Pick B') returning id into b;
  perform public.life_set_top3(current_date, array[b, a]);
  select count(*) into n from public.life_tasks
  where (id = b and top3_rank = 1 or id = a and top3_rank = 2) and top3_date = current_date;
  if n <> 2 then raise exception 'FAIL: top 3 not set in tap order'; end if;
  select count(*) into n from public.life_tasks
  where top3_date = current_date and top3_rank is not null and completed_at is null
    and id not in (a, b);
  if n <> 0 then raise exception 'FAIL: earlier picks for today were kept'; end if;

  -- Swapping is fine in one call (the unique index would trip a row-by-row swap).
  perform public.life_set_top3(current_date, array[a, b]);
  select count(*) into n from public.life_tasks where id = a and top3_rank = 1;
  if n <> 1 then raise exception 'FAIL: swapping ranks'; end if;

  begin
    perform public.life_set_top3(current_date, array[a, partner]);
    raise exception 'FAIL: a1 ranked the partner''s task';
  exception when no_data_found then null;
  end;
  select count(*) into n from public.life_tasks where id = a and top3_rank = 1;
  if n <> 1 then raise exception 'FAIL: a refused pick changed the top 3'; end if;
  begin
    perform public.life_set_top3(current_date, array[a, a]);
    raise exception 'FAIL: the same task twice';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_set_top3(current_date,
      array[a, b, gen_random_uuid(), gen_random_uuid()]);
    raise exception 'FAIL: four picks';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_set_top3(current_date + 30, array[a]);
    raise exception 'FAIL: a top 3 for a far day';
  exception when invalid_parameter_value then null;
  end;
  -- An empty pick clears today's open top 3.
  perform public.life_set_top3(current_date, array[]::uuid[]);
  select count(*) into n from public.life_tasks
  where top3_date = current_date and top3_rank is not null and completed_at is null;
  if n <> 0 then raise exception 'FAIL: clearing the top 3'; end if;
end $$;

-- 22b. Dates and copies: "every N days after done" may come before the old date, missing
--      or endless dates are refused, and there's one open copy at most.
do $$
declare t uuid; copy uuid; n int;
begin
  -- Every 7 days, due in 20 days, done today: next due in 7 days (before the old one).
  insert into public.life_tasks (title, due_date, repeat_kind, repeat_every_days)
  values ('Every 7', current_date + 20, 'after_completion', 7) returning id into t;
  begin
    perform public.life_complete_task(t, null, current_date + 7);
    raise exception 'FAIL: an after-completion task lost its due date';
  exception when invalid_parameter_value then null;
  end;
  select c.next_id into copy from public.life_complete_task(t, current_date + 7, null) c;
  if copy is null then raise exception 'FAIL: done early, every 7 days was refused'; end if;
  -- Its copy (show-from style, no due) ticked at once: the same day again is fine.
  insert into public.life_tasks (title, list, show_from, repeat_kind, repeat_every_days)
  values ('Every 7 scheduled', 'scheduled', current_date + 7, 'after_completion', 7)
  returning id into t;
  select c.next_id into copy from public.life_complete_task(t, null, current_date + 7) c;
  if copy is null then raise exception 'FAIL: ticking a scheduled every-7 task early'; end if;

  -- A repeating task needs its next date: show-from only, and no dates at all.
  insert into public.life_tasks (title, list, show_from, repeat_kind)
  values ('Show-from daily', 'scheduled', current_date + 1, 'daily') returning id into t;
  begin
    perform public.life_complete_task(t);
    raise exception 'FAIL: a show-from repeat completed without its next date';
  exception when invalid_parameter_value then null;
  end;
  insert into public.life_tasks (title, repeat_kind) values ('Undated daily', 'daily')
  returning id into t;
  begin
    perform public.life_complete_task(t);
    raise exception 'FAIL: an undated repeat completed without its next date';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_complete_task(t, null, 'infinity'::date);
    raise exception 'FAIL: an endless next date';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_complete_task(t, null, current_date + 500);
    raise exception 'FAIL: a next date years away';
  exception when invalid_parameter_value then null;
  end;
  select count(*) into n from public.life_tasks where id = t and completed_at is null;
  if n <> 1 then raise exception 'FAIL: a refused completion still completed the task'; end if;

  -- Complete, reopen from Show completed, complete again: still one open copy.
  perform public.life_complete_task(t, null, current_date + 1);
  perform public.life_reopen_task(t);
  perform public.life_complete_task(t, null, current_date + 1);
  select count(*) into n from public.life_tasks where repeated_from = t;
  if n <> 1 then raise exception 'FAIL: % copies after complete, reopen, complete', n; end if;

  -- The partner's done task and its open copy: Undo can't touch either.
  if public.life_reopen_task('00000000-0000-4000-8000-0000000018a2', true) then
    raise exception 'FAIL: a1 reopened the partner''s done task';
  end if;
end $$;
reset role;

-- An outsider (signed in, not on the allowlist) can't use the definer function.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
begin
  perform public.life_complete_task('00000000-0000-4000-8000-0000000018b1', null, current_date + 1);
  raise exception 'FAIL: an outsider called life_complete_task';
exception when insufficient_privilege then null;
end $$;
reset role;

set local role anon;
do $$
begin
  begin
    perform public.life_complete_task('00000000-0000-4000-8000-0000000018a1');
    raise exception 'FAIL: anon can call life_complete_task';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_reopen_task('00000000-0000-4000-8000-0000000018a1');
    raise exception 'FAIL: anon can call life_reopen_task';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_set_top3(current_date, array[]::uuid[]);
    raise exception 'FAIL: anon can call life_set_top3';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- The partner's repeating task is untouched, with no copy.
do $$
declare n int;
begin
  select count(*) into n from public.life_tasks
  where id = '00000000-0000-4000-8000-0000000018a1' and completed_at is null and top3_rank is null;
  if n <> 1 then raise exception 'FAIL: the partner''s task changed'; end if;
  select count(*) into n from public.life_tasks
  where repeated_from = '00000000-0000-4000-8000-0000000018a1';
  if n <> 0 then raise exception 'FAIL: a copy of the partner''s task exists'; end if;
  select count(*) into n from public.life_tasks
  where id = '00000000-0000-4000-8000-0000000018a2' and completed_at is not null;
  if n <> 1 then raise exception 'FAIL: the partner''s done task was reopened'; end if;
  select count(*) into n from public.life_tasks
  where id = '00000000-0000-4000-8000-0000000018a3' and deleted_at is null;
  if n <> 1 then raise exception 'FAIL: the partner''s copy was removed'; end if;
  select count(*) into n from public.life_tasks
  where id = '00000000-0000-4000-8000-0000000018b1' and completed_at is null;
  if n <> 1 then raise exception 'FAIL: the outsider''s task was completed'; end if;
end $$;

-- 23. Weekly review: one row per user and review week, written only through
--     life_review_set_step. Own rows only; the week is the user's review week (a
--     Monday, the previous one on Mondays), never far off.
-- The partner already has this week's review with one step.
insert into public.life_reviews (user_id, week_start, steps)
values (
  '00000000-0000-4000-8000-0000000000e5',
  case when extract(isodow from current_date) = 1 then current_date - 7
       else date_trunc('week', current_date)::date end,
  '{inbox}'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  w date := case when extract(isodow from current_date) = 1 then current_date - 7
                 else date_trunc('week', current_date)::date end;
  s text;
  done boolean;
  n int;
begin
  -- The partner's review is invisible.
  select count(*) into n from public.life_reviews
  where user_id = '00000000-0000-4000-8000-0000000000e5';
  if n <> 0 then raise exception 'FAIL: a1 sees the partner''s review'; end if;

  -- First step creates the row; marking it twice keeps one copy.
  if public.life_review_set_step(w, 'inbox', true) then
    raise exception 'FAIL: one step completed the review';
  end if;
  perform public.life_review_set_step(w, 'inbox', true);
  select cardinality(steps) into n from public.life_reviews where week_start = w;
  if n is distinct from 1 then raise exception 'FAIL: inbox marked % times', n; end if;

  -- All 7: complete. Unmarking one reopens it; marking it again completes it again.
  foreach s in array array['focus', 'waiting', 'scheduled', 'projects', 'someday'] loop
    done := public.life_review_set_step(w, s, true);
  end loop;
  if done then raise exception 'FAIL: complete with 6 of 7 steps'; end if;
  if not public.life_review_set_step(w, 'brain_dump', true) then
    raise exception 'FAIL: 7 of 7 steps did not complete the review';
  end if;
  select count(*) into n from public.life_reviews
  where week_start = w and completed_at is not null and cardinality(steps) = 7;
  if n <> 1 then raise exception 'FAIL: the completed review has no completed_at'; end if;
  if public.life_review_set_step(w, 'brain_dump', false) then
    raise exception 'FAIL: unmarking a step kept the review complete';
  end if;
  select count(*) into n from public.life_reviews
  where week_start = w and completed_at is null and not ('brain_dump' = any (steps));
  if n <> 1 then raise exception 'FAIL: unmarking left completed_at or the step'; end if;
  if not public.life_review_set_step(w, 'brain_dump', true) then
    raise exception 'FAIL: marking the last step again did not complete';
  end if;

  -- Bad input: unknown, missing step or flag; not a Monday; too old; too far ahead.
  begin
    perform public.life_review_set_step(w, 'next', true);
    raise exception 'FAIL: an unknown step';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_review_set_step(w, null, true);
    raise exception 'FAIL: a missing step';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_review_set_step(w, 'inbox', null);
    raise exception 'FAIL: a missing done flag';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_review_set_step(w + 1, 'inbox', true);
    raise exception 'FAIL: a week starting on a Tuesday';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_review_set_step(w - 14, 'inbox', true);
    raise exception 'FAIL: a review two weeks back';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_review_set_step(w + 14, 'inbox', true);
    raise exception 'FAIL: a review weeks ahead';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_review_set_step(null, 'inbox', true);
    raise exception 'FAIL: a missing week';
  exception when invalid_parameter_value then null;
  end;

  -- Only the function writes: no direct insert, update or delete.
  begin
    insert into public.life_reviews (week_start) values (w - 7);
    raise exception 'FAIL: a1 inserted a review directly';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.life_reviews set completed_at = null where week_start = w;
    raise exception 'FAIL: a1 updated a review directly';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.life_reviews where week_start = w;
    raise exception 'FAIL: a1 deleted a review directly';
  exception when insufficient_privilege then null;
  end;

  select count(*) into n from public.life_reviews;
  if n <> 1 then raise exception 'FAIL: a1 sees % reviews, expected 1', n; end if;
end $$;
reset role;

-- An outsider (signed in, not on the allowlist) can't write or read reviews.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  begin
    perform public.life_review_set_step(
      case when extract(isodow from current_date) = 1 then current_date - 7
           else date_trunc('week', current_date)::date end,
      'inbox', true);
    raise exception 'FAIL: an outsider called life_review_set_step';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.life_reviews;
  if n <> 0 then raise exception 'FAIL: an outsider sees % reviews', n; end if;
end $$;
reset role;

set local role anon;
do $$
begin
  begin
    perform public.life_review_set_step(current_date, 'inbox', true);
    raise exception 'FAIL: anon can call life_review_set_step';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.life_reviews;
    raise exception 'FAIL: anon can read life_reviews';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- service_role (EXECUTE revoked on purpose) and the unconfirmed spoofer can't use it.
set local role service_role;
do $$
begin
  perform public.life_review_set_step(current_date, 'inbox', true);
  raise exception 'FAIL: service_role can call life_review_set_step';
exception when insufficient_privilege then null;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000c3","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  begin
    perform public.life_review_set_step(
      case when extract(isodow from current_date) = 1 then current_date - 7
           else date_trunc('week', current_date)::date end,
      'inbox', true);
    raise exception 'FAIL: the spoofer called life_review_set_step';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.life_reviews;
  if n <> 0 then raise exception 'FAIL: the spoofer sees % reviews', n; end if;
end $$;
reset role;

-- The week window's edges: the first Monday on or after current_date - 8 is accepted,
-- the Monday before it and the first Monday after today are refused.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  oldest date := (current_date - 8)
    + ((8 - extract(isodow from current_date - 8)::int) % 7);
  ahead date := current_date + (8 - extract(isodow from current_date)::int);
begin
  -- Marking only (oldest may be a1's review week, whose inbox is already marked).
  perform public.life_review_set_step(oldest, 'inbox', true);
  begin
    perform public.life_review_set_step(oldest - 7, 'inbox', true);
    raise exception 'FAIL: a Monday before the window';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_review_set_step(ahead, 'inbox', true);
    raise exception 'FAIL: next week''s Monday';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

-- The partner's review is as it was; a1 has one complete review; the outsider none.
do $$
declare n int;
begin
  select count(*) into n from public.life_reviews
  where user_id = '00000000-0000-4000-8000-0000000000e5' and steps = '{inbox}'
    and completed_at is null;
  if n <> 1 then raise exception 'FAIL: the partner''s review changed'; end if;
  select count(*) into n from public.life_reviews
  where user_id = '00000000-0000-4000-8000-0000000000a1' and completed_at is not null;
  if n <> 1 then raise exception 'FAIL: a1''s review is not complete'; end if;
  select count(*) into n from public.life_reviews
  where user_id = '00000000-0000-4000-8000-0000000000b2';
  if n <> 0 then raise exception 'FAIL: the outsider has a review'; end if;
end $$;

-- 24. Life fixes: checklists (own items on own tasks only, up to 50, reordered in one go,
--     copied unticked to a repeating task's next copy) and deleting a project with Undo
--     (only through the functions, own projects only).
insert into public.life_task_checklist (id, task_id, user_id, text)
values ('00000000-0000-4000-8000-0000000019a1', '00000000-0000-4000-8000-0000000016a3',
        '00000000-0000-4000-8000-0000000000e5', 'Partner item');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  t uuid; r uuid; copy uuid; a uuid; b uuid; c uuid; n int;
  partner_task constant uuid := '00000000-0000-4000-8000-0000000016a3';
  partner_item constant uuid := '00000000-0000-4000-8000-0000000019a1';
begin
  -- The partner's items are invisible and can't be changed or removed.
  select count(*) into n from public.life_task_checklist;
  if n <> 0 then raise exception 'FAIL: a1 sees % checklist items of another user', n; end if;
  update public.life_task_checklist set done = true where id = partner_item;
  delete from public.life_task_checklist where id = partner_item;

  -- No item on the partner's task (the composite foreign key).
  begin
    insert into public.life_task_checklist (task_id, text) values (partner_task, 'x');
    raise exception 'FAIL: a1 added an item to the partner''s task';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.life_task_checklist (task_id, user_id, text)
    values (partner_task, '00000000-0000-4000-8000-0000000000e5', 'x');
    raise exception 'FAIL: a1 added an item as the partner';
  exception when insufficient_privilege then null;
  end;

  insert into public.life_tasks (title) values ('Checklist task') returning id into t;
  insert into public.life_task_checklist (task_id, text, position) values (t, 'A', 0)
  returning id into a;
  insert into public.life_task_checklist (task_id, text, position) values (t, 'B', 1)
  returning id into b;
  insert into public.life_task_checklist (task_id, text, position) values (t, 'C', 2)
  returning id into c;
  update public.life_task_checklist set done = true, text = 'A2' where id = a;

  -- An item never moves to another task; text can't be blank.
  begin
    update public.life_task_checklist set task_id = partner_task where id = a;
    raise exception 'FAIL: an item moved to another task';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.life_task_checklist (task_id, text) values (t, '  ');
    raise exception 'FAIL: a blank item';
  exception when check_violation then null;
  end;

  -- Reorder: every item once, or nothing.
  perform public.life_reorder_checklist(t, array[c, a, b]);
  select count(*) into n from public.life_task_checklist
  where (id = c and position = 0) or (id = a and position = 1) or (id = b and position = 2);
  if n <> 3 then raise exception 'FAIL: reorder did not save the order'; end if;
  begin
    perform public.life_reorder_checklist(t, array[c, a]);
    raise exception 'FAIL: reorder with an item missing';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_reorder_checklist(t, array[c, a, a]);
    raise exception 'FAIL: reorder with an item twice';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_reorder_checklist(t, array[c, a, partner_item]);
    raise exception 'FAIL: reorder with the partner''s item';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_reorder_checklist(partner_task, array[partner_item]);
    raise exception 'FAIL: reorder of the partner''s task';
  exception when invalid_parameter_value then null;
  end;

  -- Up to 50 items per task.
  insert into public.life_task_checklist (task_id, text, position)
  select t, 'Item ' || i, i from generate_series(3, 49) as i;
  begin
    insert into public.life_task_checklist (task_id, text) values (t, 'One too many');
    raise exception 'FAIL: a 51st item';
  exception when check_violation then null;
  end;

  -- Deleting the task removes its items.
  delete from public.life_tasks where id = t;
  select count(*) into n from public.life_task_checklist where task_id = t;
  if n <> 0 then raise exception 'FAIL: % items outlived their task', n; end if;

  -- A repeating task's next copy gets the checklist, unticked, in order.
  insert into public.life_tasks (title, list, repeat_kind) values ('Repeat list', 'next', 'daily')
  returning id into r;
  insert into public.life_task_checklist (task_id, text, done, position)
  values (r, 'First', true, 0), (r, 'Second', false, 1);
  select x.next_id into copy from public.life_complete_task(r, null, current_date + 1) x;
  select count(*) into n from public.life_task_checklist
  where task_id = copy and not done
    and ((text = 'First' and position = 0) or (text = 'Second' and position = 1));
  if n <> 2 then raise exception 'FAIL: the next copy''s checklist is not as expected'; end if;
  select count(*) into n from public.life_task_checklist where task_id = r and done;
  if n <> 1 then raise exception 'FAIL: completing changed the done task''s checklist'; end if;
  -- Undo removes the copy and its items.
  perform public.life_reopen_task(r, true);
  select count(*) into n from public.life_task_checklist where task_id = copy;
  if n <> 0 then raise exception 'FAIL: Undo left the copy''s checklist'; end if;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  p uuid; inbox uuid; sched uuid; waiting uuid; done_task uuid; ranked uuid; other uuid;
  n int;
  partner_project constant uuid := '00000000-0000-4000-8000-0000000016a1';
begin
  -- Keep tasks: open Inbox and Scheduled go to Next, the rest keep their list; all lose
  -- the project. Undo puts them back.
  insert into public.life_projects (name) values ('Keep project') returning id into p;
  insert into public.life_tasks (title, list, project_id) values ('K inbox', 'inbox', p)
  returning id into inbox;
  insert into public.life_tasks (title, list, show_from, project_id)
  values ('K scheduled', 'scheduled', current_date + 30, p) returning id into sched;
  insert into public.life_tasks (title, list, waiting_for, project_id)
  values ('K waiting', 'waiting', 'Ana', p) returning id into waiting;
  insert into public.life_tasks (title, list, project_id, completed_at)
  values ('K done', 'inbox', p, now()) returning id into done_task;

  if not public.life_delete_project(p, false) then
    raise exception 'FAIL: delete (keep tasks) did nothing';
  end if;
  select count(*) into n from public.life_projects
  where id = p and deleted_at is not null and deleted_moves is not null;
  if n <> 1 then raise exception 'FAIL: the project is not soft-deleted'; end if;
  select count(*) into n from public.life_tasks
  where project_id is null and deleted_at is null and (
    (id = inbox and list = 'next')
    or (id = sched and list = 'next' and show_from is null)
    or (id = waiting and list = 'waiting')
    or (id = done_task and list = 'inbox'));
  if n <> 4 then raise exception 'FAIL: kept tasks are not as expected (% of 4)', n; end if;

  -- Only the functions set the delete columns; a deleted project can't be deleted again.
  begin
    update public.life_projects set deleted_at = null where id = p;
    raise exception 'FAIL: a1 restored a project directly';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.life_projects set deleted_moves = '[]' where id = p;
    raise exception 'FAIL: a1 wrote deleted_moves';
  exception when insufficient_privilege then null;
  end;
  if public.life_delete_project(p, true) then
    raise exception 'FAIL: a deleted project was deleted again';
  end if;

  -- Moved by hand before Undo: that task stays where it was put; a date set on a task
  -- the delete didn't move survives Undo.
  update public.life_tasks set list = 'someday' where id = inbox;
  update public.life_tasks set show_from = current_date + 3 where id = waiting;
  if not public.life_restore_project(p) then raise exception 'FAIL: restore did nothing'; end if;
  select count(*) into n from public.life_tasks
  where project_id = p and deleted_at is null and (
    (id = sched and list = 'scheduled' and show_from = current_date + 30)
    or (id = waiting and list = 'waiting' and show_from = current_date + 3)
    or (id = done_task and list = 'inbox'));
  if n <> 3 then raise exception 'FAIL: restore did not put tasks back (% of 3)', n; end if;
  select count(*) into n from public.life_tasks
  where id = inbox and project_id is null and list = 'someday';
  if n <> 1 then raise exception 'FAIL: restore overrode a task moved since'; end if;
  select count(*) into n from public.life_projects
  where id = p and deleted_at is null and deleted_moves is null;
  if n <> 1 then raise exception 'FAIL: the project is not restored'; end if;
  if public.life_restore_project(p) then
    raise exception 'FAIL: restored a project that is not deleted';
  end if;

  -- Delete tasks too: they go with it (same moment); Undo brings back exactly those,
  -- dropping a top 3 rank another task took meanwhile (a day no other check uses).
  update public.life_tasks set top3_rank = 1, top3_date = date '2000-01-03', list = 'next'
  where id = sched returning id into ranked;
  update public.life_tasks set deleted_at = now() - interval '1 hour' where id = waiting;
  if not public.life_delete_project(p, true) then
    raise exception 'FAIL: delete (with tasks) did nothing';
  end if;
  select count(*) into n from public.life_tasks
  where project_id = p and deleted_at is null;
  if n <> 0 then raise exception 'FAIL: % tasks outlived their deleted project', n; end if;
  insert into public.life_tasks (title, list, top3_rank, top3_date)
  values ('Took rank 1', 'next', 1, date '2000-01-03') returning id into other;
  if not public.life_restore_project(p) then raise exception 'FAIL: restore did nothing'; end if;
  select count(*) into n from public.life_tasks
  where project_id = p and deleted_at is null;
  if n <> 2 then raise exception 'FAIL: restore brought back % tasks, expected 2', n; end if;
  select count(*) into n from public.life_tasks
  where id = ranked and top3_rank is null and top3_date is null;
  if n <> 1 then raise exception 'FAIL: a taken top 3 rank was not dropped'; end if;
  select count(*) into n from public.life_tasks where id = waiting and deleted_at is not null;
  if n <> 1 then raise exception 'FAIL: restore brought back a task deleted before'; end if;

  -- The partner's project: no delete, no restore; a missing choice is refused.
  if public.life_delete_project(partner_project, true) then
    raise exception 'FAIL: a1 deleted the partner''s project';
  end if;
  if public.life_restore_project(partner_project) then
    raise exception 'FAIL: a1 restored the partner''s project';
  end if;
  begin
    perform public.life_delete_project(p, null);
    raise exception 'FAIL: delete without a choice';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

do $$
declare n int;
begin
  select count(*) into n from public.life_projects
  where id = '00000000-0000-4000-8000-0000000016a1' and deleted_at is null;
  if n <> 1 then raise exception 'FAIL: the partner''s project changed'; end if;
  select count(*) into n from public.life_task_checklist
  where id = '00000000-0000-4000-8000-0000000019a1' and not done;
  if n <> 1 then raise exception 'FAIL: the partner''s checklist item changed'; end if;
  select count(*) into n from public.life_tasks
  where id = '00000000-0000-4000-8000-0000000016a3' and project_id is not null;
  if n <> 1 then raise exception 'FAIL: the partner''s task lost its project'; end if;
end $$;

-- An outsider and the unconfirmed spoofer: refused, and no items visible.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  begin
    perform public.life_delete_project('00000000-0000-4000-8000-0000000016a1', false);
    raise exception 'FAIL: an outsider called life_delete_project';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_restore_project('00000000-0000-4000-8000-0000000016a1');
    raise exception 'FAIL: an outsider called life_restore_project';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.life_task_checklist;
  if n <> 0 then raise exception 'FAIL: an outsider sees % checklist items', n; end if;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000c3","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  begin
    perform public.life_delete_project('00000000-0000-4000-8000-0000000016a1', false);
    raise exception 'FAIL: the spoofer called life_delete_project';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.life_task_checklist;
  if n <> 0 then raise exception 'FAIL: the spoofer sees % checklist items', n; end if;
end $$;
reset role;

set local role anon;
do $$
begin
  begin
    perform 1 from public.life_task_checklist;
    raise exception 'FAIL: anon can read life_task_checklist';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_reorder_checklist('00000000-0000-4000-8000-0000000016a3', array[]::uuid[]);
    raise exception 'FAIL: anon can call life_reorder_checklist';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_delete_project('00000000-0000-4000-8000-0000000016a1', false);
    raise exception 'FAIL: anon can call life_delete_project';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_restore_project('00000000-0000-4000-8000-0000000016a1');
    raise exception 'FAIL: anon can call life_restore_project';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- service_role (EXECUTE revoked on purpose) can't delete or restore projects.
set local role service_role;
do $$
begin
  begin
    perform public.life_delete_project('00000000-0000-4000-8000-0000000016a1', false);
    raise exception 'FAIL: service_role can call life_delete_project';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_restore_project('00000000-0000-4000-8000-0000000016a1');
    raise exception 'FAIL: service_role can call life_restore_project';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 25. Reordering tasks: only the caller's own open tasks, each once; the group swaps the
--     positions it holds (ties are numbered first), other tasks keep theirs.
insert into public.life_tasks (id, user_id, title, list)
values ('00000000-0000-4000-8000-0000000020a1', '00000000-0000-4000-8000-0000000000e5',
        'Partner order', 'next');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  a uuid; b uuid; c uuid; other uuid; done_task uuid; n int; other_before int;
  partner constant uuid := '00000000-0000-4000-8000-0000000020a1';
begin
  -- New tasks all start at sort_order 0: the first reorder numbers them, then orders.
  insert into public.life_tasks (title, list) values ('Order A', 'next') returning id into a;
  insert into public.life_tasks (title, list) values ('Order B', 'next') returning id into b;
  insert into public.life_tasks (title, list) values ('Order C', 'next') returning id into c;
  insert into public.life_tasks (title, list) values ('Order other', 'someday')
  returning id into other;

  perform public.life_reorder_tasks(array[c, a, b]);
  select count(*) into n from (
    select id, row_number() over (order by sort_order, created_at, id) as r
    from public.life_tasks where id in (a, b, c)
  ) x where (id = c and r = 1) or (id = a and r = 2) or (id = b and r = 3);
  if n <> 3 then raise exception 'FAIL: reorder did not save C, A, B'; end if;
  select count(distinct sort_order) into n from public.life_tasks where id in (a, b, c);
  if n <> 3 then raise exception 'FAIL: reordered tasks still share positions'; end if;

  -- Distinct positions: only the group's tasks change, and only among their own slots.
  select sort_order into other_before from public.life_tasks where id = other;
  perform public.life_reorder_tasks(array[b, c]);
  select count(*) into n from (
    select id, row_number() over (order by sort_order) as r
    from public.life_tasks where id in (a, b, c)
  ) x where (id = b and r = 1) or (id = a and r = 2) or (id = c and r = 3);
  if n <> 3 then raise exception 'FAIL: reordering two moved the third'; end if;
  select count(*) into n from public.life_tasks where id = other and sort_order = other_before;
  if n <> 1 then raise exception 'FAIL: a task outside the group moved'; end if;

  -- Numbered below 0: a task added afterwards (at 0) still comes last.
  insert into public.life_tasks (title, list) values ('Order D', 'next');
  select count(*) into n from public.life_tasks
  where id in (a, b, c, other) and sort_order >= 0;
  if n <> 0 then raise exception 'FAIL: renumbered tasks are not below new ones'; end if;

  -- Refused: the partner's task, a done task, a repeat, nothing, a null.
  begin
    perform public.life_reorder_tasks(array[a, partner]);
    raise exception 'FAIL: reordered the partner''s task';
  exception when no_data_found then null;
  end;
  insert into public.life_tasks (title, completed_at) values ('Order done', now())
  returning id into done_task;
  begin
    perform public.life_reorder_tasks(array[a, done_task]);
    raise exception 'FAIL: reordered a done task';
  exception when no_data_found then null;
  end;
  begin
    perform public.life_reorder_tasks(array[a, a]);
    raise exception 'FAIL: the same task twice';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_reorder_tasks(array[]::uuid[]);
    raise exception 'FAIL: an empty reorder';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.life_reorder_tasks(array[a, null]);
    raise exception 'FAIL: a null task';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

do $$
declare n int;
begin
  select count(*) into n from public.life_tasks
  where id = '00000000-0000-4000-8000-0000000020a1' and sort_order = 0;
  if n <> 1 then raise exception 'FAIL: the partner''s task order changed'; end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
begin
  perform public.life_reorder_tasks(array['00000000-0000-4000-8000-0000000020a1'::uuid]);
  raise exception 'FAIL: an outsider reordered a task';
exception when no_data_found then null;
end $$;
reset role;

set local role anon;
do $$
begin
  perform public.life_reorder_tasks(array['00000000-0000-4000-8000-0000000020a1'::uuid]);
  raise exception 'FAIL: anon can call life_reorder_tasks';
exception when insufficient_privilege then null;
end $$;
reset role;

-- 26. Areas: own rows only, palette colours, unique names (ignoring case) among areas not
--     deleted; delete keeps the projects (Undo puts the same ones back); reordering areas
--     and projects; convert to note and its Undo only on the caller's own task and note.
insert into public.life_areas (id, user_id, name, color)
values ('00000000-0000-4000-8000-0000000026a1', '00000000-0000-4000-8000-0000000000e5',
        'Partner area', '#7CC4FF');
insert into public.life_projects (id, user_id, name, area_id)
values ('00000000-0000-4000-8000-0000000026b1', '00000000-0000-4000-8000-0000000000e5',
        'Partner project', '00000000-0000-4000-8000-0000000026a1');
insert into public.life_tasks (id, user_id, title, list)
values ('00000000-0000-4000-8000-0000000026c1', '00000000-0000-4000-8000-0000000000e5',
        'Partner task', 'next');
insert into public.life_tags (id, user_id, name)
values ('00000000-0000-4000-8000-0000000026d1', '00000000-0000-4000-8000-0000000000e5',
        'partner-tag');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  biz uuid; home uuid; again uuid; p1 uuid; p2 uuid; p3 uuid; task uuid; other_task uuid;
  tag uuid; note uuid; n int; ok boolean; v_created timestamptz;
  partner_area constant uuid := '00000000-0000-4000-8000-0000000026a1';
  partner_project constant uuid := '00000000-0000-4000-8000-0000000026b1';
  partner_task constant uuid := '00000000-0000-4000-8000-0000000026c1';
  partner_tag constant uuid := '00000000-0000-4000-8000-0000000026d1';
begin
  insert into public.life_areas (name, color) values ('Business', '#FF7A2E') returning id into biz;
  insert into public.life_areas (name, color) values ('Home', '#C6F25B') returning id into home;

  -- Names: trimmed, 1 to 30, unique ignoring case; colours from the palette only.
  begin
    insert into public.life_areas (name, color) values ('BUSINESS', '#FF7A2E');
    raise exception 'FAIL: a duplicate area name (other case)';
  exception when unique_violation then null;
  end;
  begin
    insert into public.life_areas (name, color) values (' Padded', '#FF7A2E');
    raise exception 'FAIL: an untrimmed area name';
  exception when check_violation then null;
  end;
  begin
    insert into public.life_areas (name, color) values (repeat('x', 31), '#FF7A2E');
    raise exception 'FAIL: a 31-character area name';
  exception when check_violation then null;
  end;
  begin
    insert into public.life_areas (name, color) values ('Red', '#FF0000');
    raise exception 'FAIL: a colour outside the palette';
  exception when check_violation then null;
  end;

  -- The partner's area: not visible, not changeable, not usable for a project.
  select count(*) into n from public.life_areas where id = partner_area;
  if n <> 0 then raise exception 'FAIL: read the partner''s area'; end if;
  update public.life_areas set name = 'Hacked' where id = partner_area;
  delete from public.life_areas where id = partner_area;
  begin
    insert into public.life_projects (name, area_id) values ('x', partner_area);
    raise exception 'FAIL: a project in the partner''s area';
  exception when foreign_key_violation then null;
  end;
  begin
    update public.life_areas set deleted_at = now() where id = biz;
    raise exception 'FAIL: deleted_at is a client column';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.life_areas (name, color, user_id)
    values ('Spoof', '#FF7A2E', '00000000-0000-4000-8000-0000000000e5');
    raise exception 'FAIL: an area for another user';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.life_projects set area_id = partner_area where id = (
      select id from public.life_projects limit 1);
    raise exception 'FAIL: moved a project into the partner''s area';
  exception when foreign_key_violation then null;
  end;
  begin
    update public.life_areas set deleted_projects = '{}' where id = biz;
    raise exception 'FAIL: deleted_projects is a client column';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.life_areas set user_id = '00000000-0000-4000-8000-0000000000e5' where id = biz;
    raise exception 'FAIL: user_id is a client column';
  exception when insufficient_privilege then null;
  end;
  if public.life_delete_area(partner_area) then
    raise exception 'FAIL: deleted the partner''s area';
  end if;
  if public.life_restore_area(partner_area) then
    raise exception 'FAIL: restored the partner''s area';
  end if;

  -- Delete keeps the projects (no area); Undo puts back the same ones, unless moved since.
  insert into public.life_projects (name, area_id) values ('Area P1', biz) returning id into p1;
  insert into public.life_projects (name, area_id) values ('Area P2', biz) returning id into p2;
  insert into public.life_projects (name, area_id) values ('Area P3', home) returning id into p3;
  if not public.life_delete_area(biz) then raise exception 'FAIL: delete own area'; end if;
  select count(*) into n from public.life_projects where id in (p1, p2) and area_id is null;
  if n <> 2 then raise exception 'FAIL: delete did not clear the projects'' area'; end if;
  select count(*) into n from public.life_projects where id = p3 and area_id = home;
  if n <> 1 then raise exception 'FAIL: delete touched another area''s project'; end if;
  begin
    update public.life_projects set area_id = biz where id = p1;
    raise exception 'FAIL: a project into a deleted area';
  exception when foreign_key_violation then null;
  end;
  update public.life_projects set area_id = home where id = p2;
  if not public.life_restore_area(biz) then raise exception 'FAIL: restore own area'; end if;
  select count(*) into n from public.life_projects where id = p1 and area_id = biz;
  if n <> 1 then raise exception 'FAIL: Undo did not put the project back'; end if;
  select count(*) into n from public.life_projects where id = p2 and area_id = home;
  if n <> 1 then raise exception 'FAIL: Undo took back a project moved since'; end if;

  -- A new area took the name meanwhile: Undo refuses.
  perform public.life_delete_area(home);
  insert into public.life_areas (name, color) values ('home', '#FFD23F') returning id into again;
  begin
    perform public.life_restore_area(home);
    raise exception 'FAIL: restored a duplicate name';
  exception when unique_violation then null;
  end;

  -- Reordering areas: own, not deleted, each once.
  perform public.life_reorder_areas(array[again, biz]);
  select count(*) into n from public.life_areas
  where (id = again and sort_order = 10) or (id = biz and sort_order = 20);
  if n <> 2 then raise exception 'FAIL: areas did not reorder'; end if;
  begin
    perform public.life_reorder_areas(array[biz, partner_area]);
    raise exception 'FAIL: reordered the partner''s area';
  exception when no_data_found then null;
  end;
  begin
    perform public.life_reorder_areas(array[biz, home]);
    raise exception 'FAIL: reordered a deleted area';
  exception when no_data_found then null;
  end;
  begin
    perform public.life_reorder_areas(array[biz]);
    raise exception 'FAIL: reordered part of the areas';
  exception when no_data_found then null;
  end;
  begin
    perform public.life_reorder_areas(array[biz, biz]);
    raise exception 'FAIL: the same area twice';
  exception when invalid_parameter_value then null;
  end;

  -- Reordering projects: the given ones swap their own positions, others keep theirs.
  perform public.life_reorder_projects(array[p3, p1]);
  select count(*) into n from (
    select id, row_number() over (order by sort_order) as r
    from public.life_projects where id in (p1, p3)
  ) x where (id = p3 and r = 1) or (id = p1 and r = 2);
  if n <> 2 then raise exception 'FAIL: projects did not reorder'; end if;
  begin
    perform public.life_reorder_projects(array[p1, partner_project]);
    raise exception 'FAIL: reordered the partner''s project';
  exception when no_data_found then null;
  end;

  -- Convert to note: own task only; the partner's project and tags are not attached.
  insert into public.life_tags (name) values ('l26-tag') returning id into tag;
  insert into public.life_tasks (title, list, project_id, starred, top3_rank, top3_date)
  values ('Convert me', 'next', p1, true, 3, current_date + 40)
  returning id into task;
  insert into public.life_tasks (title, list) values ('Other', 'next') returning id into other_task;
  begin
    perform public.life_convert_task_to_note(partner_task, 'x', '', null, null);
    raise exception 'FAIL: converted the partner''s task';
  exception when no_data_found then null;
  end;
  begin
    perform public.life_convert_task_to_note(task, repeat('x', 121), '', null, null);
    raise exception 'FAIL: a 121-character note title';
  exception when invalid_parameter_value then null;
  end;
  note := public.life_convert_task_to_note(task, 'Convert me', 'Body', partner_project,
                                           array[tag, partner_tag]);
  select count(*) into n from public.life_notes where id = note and project_id is null;
  if n <> 1 then raise exception 'FAIL: the note took the partner''s project'; end if;
  select count(*) into n from public.life_note_tags where note_id = note;
  if n <> 1 then raise exception 'FAIL: the note should have only the own tag'; end if;
  select created_at into v_created from public.life_notes where id = note;
  select count(*) into n from public.life_tasks where id = task and deleted_at = v_created;
  if n <> 1 then raise exception 'FAIL: the task was not soft-deleted with the note'; end if;

  -- Undo pairs the note with its own task only, and only the caller's.
  begin
    perform public.life_undo_convert_to_note(other_task, note);
    raise exception 'FAIL: Undo restored a task the note was not made from';
  exception when no_data_found then null;
  end;
  begin
    perform public.life_undo_convert_to_note(partner_task, note);
    raise exception 'FAIL: Undo with the partner''s task';
  exception when no_data_found then null;
  end;
  perform public.life_undo_convert_to_note(task, note);
  select count(*) into n from public.life_tasks
  where id = task and deleted_at is null and project_id = p1 and starred
    and top3_rank = 3 and top3_date = current_date + 40;
  if n <> 1 then raise exception 'FAIL: Undo did not bring the same task back'; end if;
  select count(*) into n from public.life_notes where id = note and deleted_at is not null;
  if n <> 1 then raise exception 'FAIL: Undo did not delete the note'; end if;
  begin
    perform public.life_undo_convert_to_note(task, note);
    raise exception 'FAIL: Undo ran twice';
  exception when no_data_found then null;
  end;

  -- Its top 3 place taken meanwhile: the task still comes back, without the place.
  note := public.life_convert_task_to_note(task, 'Convert me', '', null, null);
  insert into public.life_tasks (title, top3_rank, top3_date)
  values ('Took the place', 3, current_date + 40);
  perform public.life_undo_convert_to_note(task, note);
  select count(*) into n from public.life_tasks
  where id = task and deleted_at is null and top3_rank is null and starred;
  if n <> 1 then raise exception 'FAIL: Undo with a taken top 3 place'; end if;
end $$;
reset role;

do $$
declare n int;
begin
  select count(*) into n from public.life_areas
  where id = '00000000-0000-4000-8000-0000000026a1' and name = 'Partner area'
    and deleted_at is null;
  if n <> 1 then raise exception 'FAIL: the partner''s area changed'; end if;
  select count(*) into n from public.life_projects
  where id = '00000000-0000-4000-8000-0000000026b1'
    and area_id = '00000000-0000-4000-8000-0000000026a1';
  if n <> 1 then raise exception 'FAIL: the partner''s project lost its area'; end if;
  select count(*) into n from public.life_tasks
  where id = '00000000-0000-4000-8000-0000000026c1' and deleted_at is null;
  if n <> 1 then raise exception 'FAIL: the partner''s task was deleted'; end if;
end $$;

-- Not on the allowlist: refused even for their own ids.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
begin
  begin
    perform public.life_delete_area('00000000-0000-4000-8000-0000000026a1');
    raise exception 'FAIL: an outsider called life_delete_area';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_convert_task_to_note('00000000-0000-4000-8000-0000000026c1', 'x', '', null, null);
    raise exception 'FAIL: an outsider converted a task';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_undo_convert_to_note('00000000-0000-4000-8000-0000000026c1', gen_random_uuid());
    raise exception 'FAIL: an outsider called Undo';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_restore_area('00000000-0000-4000-8000-0000000026a1');
    raise exception 'FAIL: an outsider called life_restore_area';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role anon;
do $$
begin
  begin
    perform public.life_restore_area('00000000-0000-4000-8000-0000000026a1');
    raise exception 'FAIL: anon can call life_restore_area';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_delete_area('00000000-0000-4000-8000-0000000026a1');
    raise exception 'FAIL: anon can call life_delete_area';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_reorder_areas(array['00000000-0000-4000-8000-0000000026a1'::uuid]);
    raise exception 'FAIL: anon can call life_reorder_areas';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_undo_convert_to_note('00000000-0000-4000-8000-0000000026c1', gen_random_uuid());
    raise exception 'FAIL: anon can call life_undo_convert_to_note';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_reorder_projects(array['00000000-0000-4000-8000-0000000026b1'::uuid]);
    raise exception 'FAIL: anon can call life_reorder_projects';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.life_convert_task_to_note('00000000-0000-4000-8000-0000000026c1', 'x', '', null, null);
    raise exception 'FAIL: anon can call life_convert_task_to_note';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.life_areas;
    raise exception 'FAIL: anon can read life_areas';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 27. Money: the partner (e5) has settings, a period, categories and an expense; a1 must
--     not see, change or use them. Owner-only rows, palette colours, unique names, one
--     Other that can't be deleted, expenses always in a live category of the owner,
--     delete moves expenses (own target only), reorder and limits only on own rows.
insert into public.money_settings (user_id, usual_salary_cents, usual_savings_cents, payday_day)
values ('00000000-0000-4000-8000-0000000000e5', 300000, 50000, 25);
insert into public.money_periods (id, user_id, start_date, salary_cents, savings_cents)
values ('00000000-0000-4000-8000-0000000027a1', '00000000-0000-4000-8000-0000000000e5',
        current_date - 5, 300000, 50000);
insert into public.money_categories (id, user_id, name, color, is_other, sort_order)
values
  ('00000000-0000-4000-8000-0000000027b1', '00000000-0000-4000-8000-0000000000e5',
   'Partner food', '#C6F25B', false, 10),
  ('00000000-0000-4000-8000-0000000027b2', '00000000-0000-4000-8000-0000000000e5',
   'Other', '#A3A6AB', true, 20);
insert into public.money_transactions (id, user_id, kind, amount_cents, category_id, occurred_on)
values ('00000000-0000-4000-8000-0000000027c1', '00000000-0000-4000-8000-0000000000e5',
        'expense', 1234, '00000000-0000-4000-8000-0000000027b1', current_date);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  n int; food uuid; fun uuid; other uuid; spent uuid; ids uuid[];
  partner_period constant uuid := '00000000-0000-4000-8000-0000000027a1';
  partner_food constant uuid := '00000000-0000-4000-8000-0000000027b1';
  partner_other constant uuid := '00000000-0000-4000-8000-0000000027b2';
  partner_tx constant uuid := '00000000-0000-4000-8000-0000000027c1';
begin
  -- Setup: settings, the categories in order and one Other; only once.
  perform public.money_setup(260000, 40000, 25, array['Groceries', 'Fun'],
                             array['#C6F25B', '#4FD1C5']);
  select count(*) into n from public.money_settings;
  if n <> 1 then raise exception 'FAIL: a1 sees % money settings (expected own 1)', n; end if;
  select count(*) into n from public.money_categories where is_other;
  if n <> 1 then raise exception 'FAIL: a1 has % Other categories', n; end if;
  -- A second setup changes nothing.
  perform public.money_setup(1, 0, 1, '{}', '{}');
  select count(*) into n from public.money_settings where usual_salary_cents = 260000;
  if n <> 1 then raise exception 'FAIL: a second setup changed the settings'; end if;
  begin
    insert into public.money_settings (usual_salary_cents, usual_savings_cents, payday_day)
    values (1, 0, 1);
    raise exception 'FAIL: settings inserted without money_setup';
  exception when insufficient_privilege then null;
  end;
  select id into food from public.money_categories where name = 'Groceries';
  select id into fun from public.money_categories where name = 'Fun';
  select id into other from public.money_categories where is_other;

  -- The partner's rows: invisible, unchangeable, unusable.
  select count(*) into n from public.money_periods;
  if n <> 0 then raise exception 'FAIL: a1 sees % periods of another user', n; end if;
  select count(*) into n from public.money_categories where id in (partner_food, partner_other);
  if n <> 0 then raise exception 'FAIL: a1 sees the partner''s categories'; end if;
  select count(*) into n from public.money_transactions;
  if n <> 0 then raise exception 'FAIL: a1 sees % transactions of another user', n; end if;
  update public.money_settings set payday_day = 1 where user_id = '00000000-0000-4000-8000-0000000000e5';
  -- Periods change only through the salary functions (batch 3).
  begin
    update public.money_periods set salary_cents = 1 where id = partner_period;
    raise exception 'FAIL: periods are updatable directly';
  exception when insufficient_privilege then null;
  end;
  update public.money_categories set name = 'Hacked' where id = partner_food;
  update public.money_transactions set amount_cents = 1 where id = partner_tx;
  delete from public.money_transactions where id = partner_tx;
  begin
    delete from public.money_periods where id = partner_period;
    raise exception 'FAIL: periods are deletable directly';
  exception when insufficient_privilege then null;
  end;
  delete from public.money_settings where user_id = '00000000-0000-4000-8000-0000000000e5';
  begin
    insert into public.money_transactions (kind, amount_cents, category_id, occurred_on)
    values ('expense', 100, partner_food, current_date);
    raise exception 'FAIL: an expense in the partner''s category';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.money_periods (start_date, salary_cents, savings_cents, user_id)
    values (current_date, 100, 0, '00000000-0000-4000-8000-0000000000e5');
    raise exception 'FAIL: a period for another user';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.money_categories (name, color, is_other) values ('Other 2', '#A3A6AB', true);
    raise exception 'FAIL: is_other is a client column';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.money_categories set is_other = true where id = fun;
    raise exception 'FAIL: is_other is updatable';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.money_transactions set user_id = '00000000-0000-4000-8000-0000000000e5';
    raise exception 'FAIL: user_id is a client column on transactions';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.money_categories set deleted_at = now() where id = fun;
    raise exception 'FAIL: deleted_at is a client column on categories';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.money_categories where id = fun;
    raise exception 'FAIL: categories can be hard-deleted';
  exception when insufficient_privilege then null;
  end;

  -- Rows must make sense.
  begin
    insert into public.money_categories (name, color) values ('GROCERIES', '#FF7A2E');
    raise exception 'FAIL: a duplicate category name (other case)';
  exception when unique_violation then null;
  end;
  begin
    insert into public.money_categories (name, color) values ('Red', '#FF0000');
    raise exception 'FAIL: a colour outside the palette';
  exception when check_violation then null;
  end;
  begin
    insert into public.money_transactions (kind, amount_cents, occurred_on)
    values ('expense', 100, current_date);
    raise exception 'FAIL: an expense without a category';
  exception when check_violation then null;
  end;
  begin
    insert into public.money_transactions (kind, amount_cents, category_id, occurred_on)
    values ('income', 100, food, current_date);
    raise exception 'FAIL: income with a category';
  exception when check_violation then null;
  end;
  begin
    insert into public.money_transactions (kind, amount_cents, category_id, occurred_on)
    values ('expense', 0, food, current_date);
    raise exception 'FAIL: a zero amount';
  exception when check_violation then null;
  end;
  begin
    insert into public.money_transactions (kind, amount_cents, category_id, note, occurred_on)
    values ('expense', 100, food, repeat('x', 81), current_date);
    raise exception 'FAIL: an 81-character note';
  exception when check_violation then null;
  end;
  insert into public.money_periods (start_date, salary_cents, savings_cents)
  values (current_date - 10, 260000, 40000);
  begin
    insert into public.money_periods (start_date, salary_cents, savings_cents)
    values (current_date - 10, 260000, 0);
    raise exception 'FAIL: two periods on one day';
  exception when unique_violation then null;
  end;
  begin
    insert into public.money_periods (start_date, salary_cents, savings_cents)
    values (current_date, 1000, 2000);
    raise exception 'FAIL: savings above the salary';
  exception when check_violation then null;
  end;

  -- Delete moves the expenses (deleted ones too) to an own live category; Other stays.
  insert into public.money_transactions (kind, amount_cents, category_id, occurred_on)
  values ('expense', 500, fun, current_date) returning id into spent;
  update public.money_transactions set deleted_at = now() where id = spent;
  insert into public.money_transactions (kind, amount_cents, category_id, occurred_on)
  values ('expense', 700, fun, current_date);
  begin
    perform public.money_delete_category(other, food);
    raise exception 'FAIL: deleted Other';
  exception when check_violation then null;
  end;
  begin
    perform public.money_delete_category(partner_food, food);
    raise exception 'FAIL: deleted the partner''s category';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_delete_category(fun, partner_other);
    raise exception 'FAIL: moved expenses into the partner''s category';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_delete_category(other, other);
    raise exception 'FAIL: deleted Other onto itself';
  exception when check_violation then null;
  end;
  perform public.money_delete_category(fun, other);
  begin
    insert into public.money_transactions (kind, amount_cents, category_id, occurred_on)
    values ('expense', 100, food, current_date);
    perform public.money_delete_category(food, fun);
    raise exception 'FAIL: moved expenses into a deleted category';
  exception when no_data_found then null;
  end;
  select count(*) into n from public.money_transactions where category_id = other;
  if n <> 2 then raise exception 'FAIL: delete moved % of 2 expenses', n; end if;
  select count(*) into n from public.money_categories where id = fun and deleted_at is not null;
  if n <> 1 then raise exception 'FAIL: the category was not soft-deleted'; end if;
  begin
    update public.money_transactions set category_id = fun where id = spent;
    raise exception 'FAIL: an expense moved into a deleted category';
  exception when foreign_key_violation then null;
  end;
  -- Undo of a deleted expense still works (its category was moved, not lost).
  update public.money_transactions set deleted_at = null where id = spent;
  -- The name is free again.
  insert into public.money_categories (name, color) values ('fun', '#4FD1C5') returning id into fun;

  -- Reorder: the whole own list only.
  select array_agg(id order by sort_order desc) into ids from public.money_categories
  where deleted_at is null;
  perform public.money_reorder_categories(ids);
  select count(*) into n from public.money_categories where id = ids[1] and sort_order = 10;
  if n <> 1 then raise exception 'FAIL: categories did not reorder'; end if;
  begin
    perform public.money_reorder_categories(ids || partner_food);
    raise exception 'FAIL: reordered the partner''s category';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_reorder_categories(ids[1:1]);
    raise exception 'FAIL: reordered part of the categories';
  exception when no_data_found then null;
  end;

  -- Limits: own categories only; 0 clears.
  perform public.money_set_limits(array[food, fun], array[30000, 0]);
  select count(*) into n from public.money_categories
  where (id = food and limit_cents = 30000) or (id = fun and limit_cents is null);
  if n <> 2 then raise exception 'FAIL: limits not saved'; end if;
  begin
    perform public.money_set_limits(array[food, partner_food], array[100, 100]);
    raise exception 'FAIL: set a limit on the partner''s category';
  exception when no_data_found then null;
  end;
end $$;
reset role;

do $$
declare n int;
begin
  select count(*) into n from public.money_settings
  where user_id = '00000000-0000-4000-8000-0000000000e5' and payday_day = 25;
  if n <> 1 then raise exception 'FAIL: the partner''s money settings changed'; end if;
  select count(*) into n from public.money_periods
  where id = '00000000-0000-4000-8000-0000000027a1' and salary_cents = 300000;
  if n <> 1 then raise exception 'FAIL: the partner''s period changed'; end if;
  select count(*) into n from public.money_categories
  where id = '00000000-0000-4000-8000-0000000027b1' and name = 'Partner food'
    and deleted_at is null and limit_cents is null;
  if n <> 1 then raise exception 'FAIL: the partner''s category changed'; end if;
  select count(*) into n from public.money_transactions
  where id = '00000000-0000-4000-8000-0000000027c1' and amount_cents = 1234
    and category_id = '00000000-0000-4000-8000-0000000027b1';
  if n <> 1 then raise exception 'FAIL: the partner''s expense changed'; end if;
end $$;

-- Not on the allowlist: no rows, no writes, no functions.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select (select count(*) from public.money_settings) + (select count(*) from public.money_periods)
       + (select count(*) from public.money_categories) + (select count(*) from public.money_transactions)
  into n;
  if n <> 0 then raise exception 'FAIL: outsider sees % money rows', n; end if;
  begin
    insert into public.money_periods (start_date, salary_cents, savings_cents)
    values (current_date, 1, 0);
    raise exception 'FAIL: outsider started a period';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.money_categories (name, color) values ('x', '#C6F25B');
    raise exception 'FAIL: outsider created a category';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.money_transactions (kind, amount_cents, occurred_on)
    values ('income', 1, current_date);
    raise exception 'FAIL: outsider logged income';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.money_setup(1, 0, 1, '{}', '{}');
    raise exception 'FAIL: an outsider ran money_setup';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.money_reorder_categories(array['00000000-0000-4000-8000-0000000027b1'::uuid]);
    raise exception 'FAIL: an outsider reordered categories';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_set_limits(array['00000000-0000-4000-8000-0000000027b1'::uuid], array[1]);
    raise exception 'FAIL: an outsider set a limit';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_delete_category('00000000-0000-4000-8000-0000000027b1',
                                         '00000000-0000-4000-8000-0000000027b2');
    raise exception 'FAIL: an outsider called money_delete_category';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role anon;
do $$
begin
  begin
    perform 1 from public.money_settings;
    raise exception 'FAIL: anon can read money_settings';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.money_periods;
    raise exception 'FAIL: anon can read money_periods';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.money_categories;
    raise exception 'FAIL: anon can read money_categories';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.money_transactions;
    raise exception 'FAIL: anon can read money_transactions';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.money_setup(1, 0, 1, '{}', '{}');
    raise exception 'FAIL: anon can call money_setup';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.money_delete_category(gen_random_uuid(), gen_random_uuid());
    raise exception 'FAIL: anon can call money_delete_category';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.money_reorder_categories(array[gen_random_uuid()]);
    raise exception 'FAIL: anon can call money_reorder_categories';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.money_set_limits(array[gen_random_uuid()], array[1]);
    raise exception 'FAIL: anon can call money_set_limits';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 28. Money: editing a salary (money_update_period). The day stays between the previous
--     and next salary of the same user (another user's periods don't count), only on own
--     periods; start_date is not a client column; only authenticated may execute.
insert into public.money_periods (id, user_id, start_date, salary_cents, savings_cents)
values ('00000000-0000-4000-8000-0000000028a1', '00000000-0000-4000-8000-0000000000e5',
        current_date - 355, 300000, 50000);
do $$
begin
  if has_function_privilege('anon', 'public.money_update_period(uuid, date, integer, integer, uuid[], integer[])', 'execute')
     or has_function_privilege('public', 'public.money_update_period(uuid, date, integer, integer, uuid[], integer[])', 'execute') then
    raise exception 'FAIL: anon or public can execute money_update_period';
  end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  first_p uuid; middle uuid; last_p uuid; v_start date; v_salary int; n int;
  partner_period constant uuid := '00000000-0000-4000-8000-0000000027a1';
begin
  insert into public.money_periods (start_date, salary_cents, savings_cents)
  values (current_date - 400, 200000, 0) returning id into first_p;
  insert into public.money_periods (start_date, salary_cents, savings_cents)
  values (current_date - 370, 200000, 0) returning id into middle;
  insert into public.money_periods (start_date, salary_cents, savings_cents)
  values (current_date - 340, 200000, 0) returning id into last_p;

  perform public.money_update_period(middle, current_date - 365, 210000, 30000, '{}', '{}');
  select start_date, salary_cents into v_start, v_salary
  from public.money_periods where id = middle;
  if v_start <> current_date - 365 or v_salary <> 210000 then
    raise exception 'FAIL: money_update_period did not save (% / %)', v_start, v_salary;
  end if;

  begin
    perform public.money_update_period(middle, current_date - 340, 210000, 0, '{}', '{}');
    raise exception 'FAIL: a salary moved onto the next one';
  exception when sqlstate 'MP001' then null;
  end;
  begin
    perform public.money_update_period(middle, current_date - 330, 210000, 0, '{}', '{}');
    raise exception 'FAIL: a salary moved past the next one';
  exception when sqlstate 'MP001' then null;
  end;
  begin
    perform public.money_update_period(middle, current_date - 400, 210000, 0, '{}', '{}');
    raise exception 'FAIL: a salary moved onto the previous one';
  exception when sqlstate 'MP001' then null;
  end;
  begin
    perform public.money_update_period(middle, current_date - 365, 1000, 2000, '{}', '{}');
    raise exception 'FAIL: savings above the salary';
  exception when check_violation then null;
  end;
  begin
    perform public.money_update_period(middle, null, 210000, 0, '{}', '{}');
    raise exception 'FAIL: a salary without a day';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.money_update_period(last_p, current_date + 5, 210000, 0, '{}', '{}');
    raise exception 'FAIL: a salary moved into the future';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.money_update_period(gen_random_uuid(), current_date - 365, 210000, 0, '{}', '{}');
    raise exception 'FAIL: an unknown period was edited';
  exception when no_data_found then null;
  end;
  -- The partner's salary on -355 is not a neighbour of a1's.
  perform public.money_update_period(middle, current_date - 355, 210000, 0, '{}', '{}');
  -- The first salary has no lower neighbour.
  perform public.money_update_period(first_p, current_date - 500, 200000, 0, '{}', '{}');

  begin
    perform public.money_update_period(partner_period, current_date - 6, 1, 0, '{}', '{}');
    raise exception 'FAIL: a1 edited the partner''s salary';
  exception when no_data_found then null;
  end;
  begin
    update public.money_periods set start_date = current_date - 360 where id = middle;
    raise exception 'FAIL: start_date is a client column';
  exception when insufficient_privilege then null;
  end;
  perform public.money_delete_period(first_p);
  perform public.money_delete_period(middle);
  perform public.money_delete_period(last_p);
end $$;
reset role;

do $$
declare n int;
begin
  select count(*) into n from public.money_periods
  where id = '00000000-0000-4000-8000-0000000027a1'
    and start_date = current_date - 5 and salary_cents = 300000;
  if n <> 1 then raise exception 'FAIL: the partner''s salary changed'; end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000c3","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
begin
  perform public.money_update_period('00000000-0000-4000-8000-0000000027a1', current_date, 1, 0, '{}', '{}');
  raise exception 'FAIL: a spoofed email called money_update_period';
exception when insufficient_privilege then null;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
begin
  perform public.money_update_period('00000000-0000-4000-8000-0000000027a1', current_date, 1, 0, '{}', '{}');
  raise exception 'FAIL: an outsider called money_update_period';
exception when insufficient_privilege then null;
end $$;
reset role;

set local role anon;
do $$
begin
  perform public.money_update_period(gen_random_uuid(), current_date, 1, 0, '{}', '{}');
  raise exception 'FAIL: anon can call money_update_period';
exception when insufficient_privilege then null;
end $$;
reset role;

-- 29. Money batch 2: totals (money_period_spend, money_category_usage, money_period_notes)
--     sum only the caller's rows; bills are read-only to clients and written only through
--     their functions, on own bills, categories and tasks; a bill's task is completed
--     only by paying it (MB001 otherwise); pay / Undo / skip keep one open task; deleting
--     the task in Life lets go of the bill and restoring it links it again; a paid task
--     can't be reopened beside its next one (MB002); the cycle follows the bill, not a
--     moved task; only authenticated may execute.
insert into public.life_tasks (id, user_id, title, list, show_from, due_date)
values ('00000000-0000-4000-8000-0000000029d1', '00000000-0000-4000-8000-0000000000e5',
        'Pay Partner rent', 'scheduled', current_date - 5, current_date);
insert into public.money_bills (id, user_id, name, category_id, due_day, repeat, life_task_id, next_due)
values ('00000000-0000-4000-8000-0000000029e1', '00000000-0000-4000-8000-0000000000e5',
        'Partner rent', '00000000-0000-4000-8000-0000000027b1', 1, 'monthly',
        '00000000-0000-4000-8000-0000000029d1', current_date);
insert into public.money_transactions (user_id, kind, amount_cents, category_id, note, occurred_on, bill_id)
values ('00000000-0000-4000-8000-0000000000e5', 'expense', 90000,
        '00000000-0000-4000-8000-0000000027b1', 'Partner rent', current_date,
        '00000000-0000-4000-8000-0000000029e1');
do $$
declare f text;
begin
  foreach f in array array[
    'public.money_period_spend(date, integer)',
    'public.money_category_usage(uuid)',
    'public.money_period_notes(date)',
    'public.money_bill_next_due(date, integer, text)',
    'public.money_save_bill(uuid, text, uuid, integer, text, boolean, integer, date, uuid)',
    'public.money_delete_bill(uuid, boolean)',
    'public.money_pay_bill(uuid, date, integer, date)',
    'public.money_unpay_bill(uuid, uuid, uuid, uuid, date)'
  ] loop
    if has_function_privilege('anon', f, 'execute')
       or has_function_privilege('public', f, 'execute') then
      raise exception 'FAIL: anon or public can execute %', f;
    end if;
  end loop;
  if has_table_privilege('anon', 'public.money_bills', 'select')
     or has_table_privilege('anon', 'public.money_bill_paid_tasks', 'select') then
    raise exception 'FAIL: anon can read bills';
  end if;
  if has_table_privilege('authenticated', 'public.money_bill_paid_tasks', 'insert')
     or has_table_privilege('authenticated', 'public.money_bill_paid_tasks', 'delete') then
    raise exception 'FAIL: clients can write money_bill_paid_tasks';
  end if;
  if has_function_privilege('authenticated', 'public.money_bill_task_guard()', 'execute') then
    raise exception 'FAIL: clients can execute money_bill_task_guard';
  end if;
  if public.money_bill_next_due('2027-01-31', 31, 'monthly') <> '2027-02-28'
     or public.money_bill_next_due('2026-12-15', 15, 'every_2_months') <> '2027-02-15'
     or public.money_bill_next_due('2028-02-29', 29, 'yearly') <> '2029-02-28' then
    raise exception 'FAIL: money_bill_next_due disagrees with billNextDue';
  end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  n int; cat uuid; bill uuid; task uuid; next_task uuid; expense uuid; plain uuid;
  r record; r_next record; v_due date; v_done timestamptz;
  partner_bill constant uuid := '00000000-0000-4000-8000-0000000029e1';
  partner_task constant uuid := '00000000-0000-4000-8000-0000000029d1';
  partner_food constant uuid := '00000000-0000-4000-8000-0000000027b1';
begin
  select id into cat from public.money_categories where is_other;
  if cat is null then raise exception 'FAIL: a1 has no Other category for section 29'; end if;
  insert into public.money_periods (start_date, salary_cents, savings_cents)
  values (current_date - 20, 200000, 0);

  -- Totals: the partner's 900 € and 12.34 € never count.
  select count(*) into n from public.money_period_spend(current_date - 400) s
  where s.spent_cents >= 90000 or s.category_id = partner_food;
  if n <> 0 then raise exception 'FAIL: money_period_spend sums the partner''s expenses'; end if;
  select count(*) into n from public.money_period_notes(current_date - 400) s
  where s.note_key = 'partner rent';
  if n <> 0 then raise exception 'FAIL: money_period_notes shows the partner''s notes'; end if;
  select r2.expenses into n from public.money_category_usage(partner_food) r2;
  if n <> 0 then raise exception 'FAIL: money_category_usage counts the partner''s expenses'; end if;

  -- The partner's bill: invisible, unchangeable, unusable.
  select count(*) into n from public.money_bills;
  if n <> 0 then raise exception 'FAIL: a1 sees % bills of another user', n; end if;
  begin
    insert into public.money_bills (name, category_id, due_day, repeat) values ('X', cat, 1, 'monthly');
    raise exception 'FAIL: bills inserted without money_save_bill';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.money_bills set name = 'Hacked' where id = partner_bill;
    raise exception 'FAIL: bills updatable by clients';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.money_bills where id = partner_bill;
    raise exception 'FAIL: bills deletable by clients';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.money_transactions (kind, amount_cents, category_id, occurred_on, bill_id)
    values ('expense', 100, cat, current_date, partner_bill);
    raise exception 'FAIL: bill_id is a client column (insert)';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.money_transactions set bill_id = partner_bill;
    raise exception 'FAIL: bill_id is a client column (update)';
  exception when insufficient_privilege then null;
  end;
  -- The partner's bill task: invisible to a1, so no MB001 either.
  update public.life_tasks set completed_at = now() where id = partner_task;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: a1 completed the partner''s task'; end if;
  begin
    perform public.money_save_bill(null, 'Power', partner_food, 15, 'monthly', true, null, current_date + 3);
    raise exception 'FAIL: a bill in the partner''s category';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_save_bill(null, 'Power', cat, 15, 'monthly', true, null, current_date + 3, partner_task);
    raise exception 'FAIL: the partner''s task became a1''s bill task';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_save_bill(partner_bill, 'Hacked', cat, 15, 'monthly', true, null, current_date + 3);
    raise exception 'FAIL: a1 edited the partner''s bill';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_pay_bill(partner_bill, current_date, 100, current_date);
    raise exception 'FAIL: a1 paid the partner''s bill';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_delete_bill(partner_bill, true);
    raise exception 'FAIL: a1 deleted the partner''s bill';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_unpay_bill(partner_bill, null, partner_task, partner_task, current_date);
    raise exception 'FAIL: a1 undid the partner''s payment';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_save_bill(null, 'Power', cat, 15, 'monthly', true, null, current_date + 500);
    raise exception 'FAIL: a next due day years away';
  exception when invalid_parameter_value then null;
  end;

  -- A new bill makes its task "Pay <name>" due on the first due day.
  bill := public.money_save_bill(null, '  Power  ', cat, 15, 'monthly', true, 4800, current_date + 3);
  select life_task_id into task from public.money_bills where id = bill;
  select due_date into v_due from public.life_tasks where id = task and title = 'Pay Power';
  if v_due is distinct from current_date + 3 then
    raise exception 'FAIL: the bill''s task is missing or due %', v_due;
  end if;

  -- Ticking it in Life is refused: the app asks "How much?".
  begin
    update public.life_tasks set completed_at = now() where id = task;
    raise exception 'FAIL: a bill''s task completed without paying';
  exception when sqlstate 'MB001' then null;
  end;
  begin
    perform public.life_complete_task(task);
    raise exception 'FAIL: life_complete_task completed a bill''s task';
  exception when sqlstate 'MB001' then null;
  end;
  begin
    perform public.money_pay_bill(bill, (select next_due from public.money_bills where id = bill), 0, current_date);
    raise exception 'FAIL: a bill paid with €0';
  exception when check_violation then null;
  end;
  begin
    perform public.money_pay_bill(bill, (select next_due from public.money_bills where id = bill), 100, current_date + 10);
    raise exception 'FAIL: a bill paid in the future';
  exception when invalid_parameter_value then null;
  end;

  -- Paying: the expense (linked), the task done, the next one a month on.
  select * into r from public.money_pay_bill(bill, current_date + 3, 5120, current_date);
  if r.paid_due <> current_date + 3 then raise exception 'FAIL: pay returned cycle %', r.paid_due; end if;
  -- A retry (or a second device) with the cycle it showed doesn't pay the next one.
  begin
    perform public.money_pay_bill(bill, current_date + 3, 5120, current_date);
    raise exception 'FAIL: the same cycle paid twice';
  exception when no_data_found then null;
  end;
  expense := r.expense_id; next_task := r.next_task_id;
  if r.paid_task_id <> task then raise exception 'FAIL: pay returned another task'; end if;
  select count(*) into n from public.money_transactions
  where id = expense and bill_id = bill and amount_cents = 5120 and note = 'Power';
  if n <> 1 then raise exception 'FAIL: the bill''s expense is missing'; end if;
  select completed_at into v_done from public.life_tasks where id = task;
  if v_done is null then raise exception 'FAIL: the paid task is still open'; end if;
  select due_date into v_due from public.life_tasks where id = next_task and completed_at is null;
  if v_due is distinct from public.money_bill_next_due(current_date + 3, 15, 'monthly') then
    raise exception 'FAIL: the next bill task is due %', v_due;
  end if;
  select count(*) into n from public.money_bills where id = bill and life_task_id = next_task;
  if n <> 1 then raise exception 'FAIL: the bill doesn''t point at its next task'; end if;
  if current_setting('money.paying_bill', true) <> '' then
    raise exception 'FAIL: the paying flag outlived money_pay_bill';
  end if;

  -- Reopening the paid task in Life is refused: Undo the payment instead.
  begin
    update public.life_tasks set completed_at = null where id = task;
    raise exception 'FAIL: a paid bill task reopened beside its next one';
  exception when sqlstate 'MB002' then null;
  end;
  -- Undo with another cycle or another task than the payment's: refused.
  begin
    perform public.money_unpay_bill(bill, expense, task, next_task, current_date + 40);
    raise exception 'FAIL: Undo with the wrong cycle';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_unpay_bill(bill, expense, next_task, next_task, r.paid_due);
    raise exception 'FAIL: Undo with the wrong paid task';
  exception when no_data_found then null;
  end;

  -- Undo: expense gone, next task gone, paid task open again and the bill's task.
  perform public.money_unpay_bill(bill, expense, task, next_task, r.paid_due);
  select count(*) into n from public.money_transactions where id = expense;
  if n <> 0 then raise exception 'FAIL: Undo kept the bill''s expense'; end if;
  select count(*) into n from public.life_tasks where id = next_task;
  if n <> 0 then raise exception 'FAIL: Undo kept the next task'; end if;
  select count(*) into n from public.life_tasks t join public.money_bills b on b.life_task_id = t.id
  where b.id = bill and t.id = task and t.completed_at is null and b.next_due = current_date + 3;
  if n <> 1 then raise exception 'FAIL: Undo didn''t reopen the paid task and its cycle'; end if;
  begin
    perform public.money_unpay_bill(bill, expense, task, next_task, r.paid_due);
    raise exception 'FAIL: a payment was undone twice';
  exception when no_data_found then null;
  end;

  -- A task moved in Life (snoozed) doesn't move the cycle: the next one is a cycle on
  -- from the bill's due day, not from the moved day.
  update public.life_tasks set due_date = current_date + 50 where id = task;
  select * into r from public.money_pay_bill(bill, current_date + 3, null, current_date);
  if r.expense_id is not null then raise exception 'FAIL: skipping logged an expense'; end if;
  next_task := r.next_task_id;
  -- An older paid task can't be reopened either (only Undo of the last payment can).
  select * into r_next from public.money_pay_bill(bill, (select next_due from public.money_bills where id = bill), null, current_date);
  begin
    update public.life_tasks set completed_at = null where id = task;
    raise exception 'FAIL: an older paid bill task reopened';
  exception when sqlstate 'MB002' then null;
  end;
  perform public.money_unpay_bill(bill, null, next_task, r_next.next_task_id, r_next.paid_due);
  select due_date into v_due from public.life_tasks where id = next_task;
  if v_due is distinct from public.money_bill_next_due(current_date + 3, 15, 'monthly') then
    raise exception 'FAIL: a snoozed task moved the bill''s cycle (next due %)', v_due;
  end if;

  -- Editing renames the task and moves it to the new next due day.
  perform public.money_save_bill(bill, 'Power · Ignitis', cat, 20, 'monthly', true, null, current_date + 30);
  select count(*) into n from public.life_tasks
  where id = next_task and title = 'Pay Power · Ignitis' and due_date = current_date + 30;
  if n <> 1 then raise exception 'FAIL: editing the bill didn''t update its task'; end if;

  -- Deleting the task in Life lets go of the bill; restoring it (Undo) links it again.
  update public.life_tasks set deleted_at = now() where id = next_task;
  select count(*) into n from public.money_bills where id = bill and life_task_id is null;
  if n <> 1 then raise exception 'FAIL: a deleted task stayed the bill''s task'; end if;
  update public.life_tasks set deleted_at = null where id = next_task;
  select count(*) into n from public.money_bills where id = bill and life_task_id = next_task;
  if n <> 1 then raise exception 'FAIL: a restored task didn''t link to its bill again'; end if;
  -- Deleted and not restored: the next save makes a new task.
  update public.life_tasks set deleted_at = now() where id = next_task;
  perform public.money_save_bill(bill, 'Power · Ignitis', cat, 20, 'monthly', true, null, current_date + 30);
  select life_task_id into task from public.money_bills where id = bill;
  if task is null or task = next_task then
    raise exception 'FAIL: saving didn''t make the bill a new task';
  end if;
  -- Restoring the old task now keeps it deleted: the bill has a new one.
  update public.life_tasks set deleted_at = null where id = next_task;
  select count(*) into n from public.life_tasks where id = next_task and deleted_at is not null;
  if n <> 1 then raise exception 'FAIL: a second "Pay" task came back beside the new one'; end if;

  -- Deleting the bill but keeping the task: a plain task that ticks as usual.
  perform public.money_delete_bill(bill, false);
  update public.life_tasks set completed_at = now() where id = task;
  select count(*) into n from public.life_tasks where id = task and deleted_at is null;
  if n <> 1 then raise exception 'FAIL: deleting the bill removed the kept task'; end if;

  -- "This is a bill" on a plain repeating task: it stops repeating on its own.
  insert into public.life_tasks (title, list, repeat_kind, repeat_every_days, due_date)
  values ('Water bill', 'next', 'after_completion', 30, current_date) returning id into plain;
  bill := public.money_save_bill(null, 'Water', cat, 1, 'every_2_months', false, null, current_date + 2, plain);
  select count(*) into n from public.life_tasks
  where id = plain and repeat_kind is null and due_date = current_date + 2;
  if n <> 1 then raise exception 'FAIL: the converted task still repeats'; end if;
  begin
    perform public.money_save_bill(null, 'Water 2', cat, 1, 'monthly', false, null, current_date + 2, plain);
    raise exception 'FAIL: one task paid two bills';
  exception when unique_violation then null;
  end;
  -- Deleting the bill and its task.
  perform public.money_delete_bill(bill, true);
  select count(*) into n from public.life_tasks where id = plain and deleted_at is not null;
  if n <> 1 then raise exception 'FAIL: deleting the bill kept its task'; end if;
end $$;
reset role;

do $$
declare n int;
begin
  select count(*) into n from public.money_bills
  where id = '00000000-0000-4000-8000-0000000029e1' and name = 'Partner rent'
    and deleted_at is null and life_task_id = '00000000-0000-4000-8000-0000000029d1';
  if n <> 1 then raise exception 'FAIL: the partner''s bill changed'; end if;
  select count(*) into n from public.life_tasks
  where id = '00000000-0000-4000-8000-0000000029d1' and completed_at is null and deleted_at is null;
  if n <> 1 then raise exception 'FAIL: the partner''s bill task changed'; end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.money_bills;
  if n <> 0 then raise exception 'FAIL: an outsider sees % bills', n; end if;
  select count(*) into n from public.money_period_spend(current_date - 400);
  if n <> 0 then raise exception 'FAIL: an outsider gets money totals'; end if;
  select count(*) into n from public.money_period_notes(current_date - 400);
  if n <> 0 then raise exception 'FAIL: an outsider gets money notes'; end if;
  begin
    perform public.money_delete_bill('00000000-0000-4000-8000-0000000029e1', true);
    raise exception 'FAIL: an outsider called money_delete_bill';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.money_unpay_bill('00000000-0000-4000-8000-0000000029e1', null,
      gen_random_uuid(), gen_random_uuid(), current_date);
    raise exception 'FAIL: an outsider called money_unpay_bill';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.money_pay_bill('00000000-0000-4000-8000-0000000029e1', current_date, 100, current_date);
    raise exception 'FAIL: an outsider called money_pay_bill';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.money_save_bill(null, 'X', gen_random_uuid(), 1, 'monthly', true, null, current_date);
    raise exception 'FAIL: an outsider called money_save_bill';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000c3","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
begin
  perform public.money_delete_bill('00000000-0000-4000-8000-0000000029e1', true);
  raise exception 'FAIL: a spoofed email called money_delete_bill';
exception when insufficient_privilege then null;
end $$;
reset role;

set local role anon;
do $$
begin
  perform public.money_unpay_bill(gen_random_uuid(), null, gen_random_uuid(), gen_random_uuid(), current_date);
  raise exception 'FAIL: anon can call money_unpay_bill';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  perform public.money_period_spend(current_date);
  raise exception 'FAIL: anon can call money_period_spend';
exception when insufficient_privilege then null;
end $$;
reset role;

-- 30. Money batch 3: goals, the payday split, salary soft delete, accounts and the coach
--     summary. Own rows only; goals are made by money_create_goal and payday entries
--     only by the salary functions (within the savings, live own goals, each once);
--     deleting a salary hides it with its entries and Undo brings back the same id while
--     its day is free; deleted salaries older than a day are purged; up to 20 goals and
--     20 accounts; the coach summary is null until opted in and holds no notes or other
--     users' data; only authenticated may execute.
insert into public.money_goals (id, user_id, name, target_cents, color)
values ('00000000-0000-4000-8000-0000000030a1', '00000000-0000-4000-8000-0000000000e5',
        'Partner trip', 100000, '#7CC4FF');
insert into public.money_goal_entries (id, user_id, goal_id, amount_cents, occurred_on)
values ('00000000-0000-4000-8000-0000000030a2', '00000000-0000-4000-8000-0000000000e5',
        '00000000-0000-4000-8000-0000000030a1', 5000, current_date);
insert into public.money_accounts (id, user_id, name)
values ('00000000-0000-4000-8000-0000000030b1', '00000000-0000-4000-8000-0000000000e5',
        'Partner bank');
insert into public.money_account_balances (id, user_id, account_id, balance_cents, as_of)
values ('00000000-0000-4000-8000-0000000030b2', '00000000-0000-4000-8000-0000000000e5',
        '00000000-0000-4000-8000-0000000030b1', 100000, current_date);
update public.money_settings set coach_access = true
where user_id = '00000000-0000-4000-8000-0000000000e5';
-- The partner's deleted salary (older than a day) with its payday share.
insert into public.money_periods (id, user_id, start_date, salary_cents, savings_cents, deleted_at)
values ('00000000-0000-4000-8000-0000000030c1', '00000000-0000-4000-8000-0000000000e5',
        current_date - 3, 300000, 50000, now() - interval '2 days');
insert into public.money_goal_entries (id, user_id, goal_id, amount_cents, occurred_on, period_id, deleted_at)
values ('00000000-0000-4000-8000-0000000030c2', '00000000-0000-4000-8000-0000000000e5',
        '00000000-0000-4000-8000-0000000030a1', 7000, current_date - 3,
        '00000000-0000-4000-8000-0000000030c1', now() - interval '2 days');
do $$
declare f text;
begin
  foreach f in array array[
    'public.money_create_goal(text, integer, date, text, boolean, integer, date)',
    'public.money_set_period_split(uuid, uuid[], integer[])',
    'public.money_start_period(date, integer, integer, uuid[], integer[])',
    'public.money_delete_period(uuid)',
    'public.money_restore_period(uuid)',
    'public.money_coach_summary()',
    'public.money_purge_periods(uuid)'
  ] loop
    if has_function_privilege('anon', f, 'execute')
       or has_function_privilege('public', f, 'execute') then
      raise exception 'FAIL: anon or public can execute %', f;
    end if;
  end loop;
  foreach f in array array[
    'public.money_purge_periods(uuid)',
    'public.money_goal_entries_live_goal()',
    'public.money_accounts_limit()',
    'public.money_account_balances_live()'
  ] loop
    if has_function_privilege('authenticated', f, 'execute') then
      raise exception 'FAIL: clients can execute %', f;
    end if;
  end loop;
  foreach f in array array[
    'public.money_goals', 'public.money_goal_entries',
    'public.money_accounts', 'public.money_account_balances'
  ] loop
    if has_table_privilege('anon', f, 'select') then
      raise exception 'FAIL: anon can read %', f;
    end if;
  end loop;
  if has_any_column_privilege('authenticated', 'public.money_goals', 'insert')
     or has_column_privilege('authenticated', 'public.money_goal_entries', 'period_id', 'insert')
     or has_any_column_privilege('authenticated', 'public.money_goal_entries', 'update')
     or has_any_column_privilege('authenticated', 'public.money_periods', 'update')
     or has_table_privilege('authenticated', 'public.money_periods', 'delete') then
    raise exception 'FAIL: clients can write goals, payday entries or periods directly';
  end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  n int; g1 uuid; g2 uuid; p uuid; q uuid; acc uuid; v_day date; v_sum int; s jsonb;
  i int;
  partner_goal constant uuid := '00000000-0000-4000-8000-0000000030a1';
  partner_entry constant uuid := '00000000-0000-4000-8000-0000000030a2';
  partner_account constant uuid := '00000000-0000-4000-8000-0000000030b1';
  partner_period constant uuid := '00000000-0000-4000-8000-0000000027a1';
begin
  -- The partner's goals, entries and accounts: invisible, unchangeable, unusable.
  select count(*) into n from public.money_goals where id = partner_goal;
  if n <> 0 then raise exception 'FAIL: a1 sees the partner''s goal'; end if;
  select count(*) into n from public.money_goal_entries;
  if n <> 0 then raise exception 'FAIL: a1 sees % goal entries of another user', n; end if;
  select count(*) into n from public.money_accounts;
  if n <> 0 then raise exception 'FAIL: a1 sees % accounts of another user', n; end if;
  select count(*) into n from public.money_account_balances;
  if n <> 0 then raise exception 'FAIL: a1 sees % balances of another user', n; end if;
  update public.money_goals set name = 'Hacked' where id = partner_goal;
  delete from public.money_goal_entries where id = partner_entry;
  update public.money_accounts set name = 'Hacked' where id = partner_account;
  update public.money_settings set coach_access = false
  where user_id = '00000000-0000-4000-8000-0000000000e5';
  begin
    insert into public.money_goal_entries (goal_id, amount_cents, occurred_on)
    values (partner_goal, 100, current_date);
    raise exception 'FAIL: money into the partner''s goal';
  exception when no_data_found or foreign_key_violation then null;
  end;
  begin
    insert into public.money_account_balances (account_id, balance_cents, as_of)
    values (partner_account, 1, current_date);
    raise exception 'FAIL: a balance on the partner''s account';
  exception when no_data_found or foreign_key_violation then null;
  end;
  begin
    perform public.money_set_period_split(partner_period, '{}', '{}');
    raise exception 'FAIL: a1 split the partner''s salary';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_delete_period(partner_period);
    raise exception 'FAIL: a1 deleted the partner''s salary';
  exception when no_data_found then null;
  end;
  -- The partner's deleted salary: not readable, not restorable.
  select count(*) into n from public.money_periods
  where id = '00000000-0000-4000-8000-0000000030c1';
  if n <> 0 then raise exception 'FAIL: a1 sees the partner''s deleted salary'; end if;
  begin
    perform public.money_restore_period('00000000-0000-4000-8000-0000000030c1');
    raise exception 'FAIL: a1 restored the partner''s deleted salary';
  exception when no_data_found then null;
  end;
  update public.money_account_balances set balance_cents = 1
  where id = '00000000-0000-4000-8000-0000000030b2';
  delete from public.money_account_balances where id = '00000000-0000-4000-8000-0000000030b2';
  begin
    perform public.money_purge_periods('00000000-0000-4000-8000-0000000000e5');
    raise exception 'FAIL: a1 can call money_purge_periods';
  exception when insufficient_privilege then null;
  end;

  -- Goals: made with what's already saved; palette colours; whole months; up to 20.
  g1 := public.money_create_goal('Trip', 200000,
    date_trunc('month', current_date + 90)::date, '#7CC4FF', true, 5000, current_date);
  select coalesce(sum(amount_cents), 0) into v_sum from public.money_goal_entries
  where goal_id = g1;
  if v_sum <> 5000 then raise exception 'FAIL: already saved recorded as %', v_sum; end if;
  g2 := public.money_create_goal('Fund', 500000, null, '#C6F25B', true, 0, current_date);
  select count(*) into n from public.money_goal_entries where goal_id = g2;
  if n <> 0 then raise exception 'FAIL: a goal with nothing saved got an entry'; end if;
  begin
    perform public.money_create_goal('Bad', 1000, null, '#000000', true, 0, current_date);
    raise exception 'FAIL: a goal colour outside the palette';
  exception when check_violation then null;
  end;
  begin
    perform public.money_create_goal('Bad', 1000, date_trunc('month', current_date)::date + 1,
      '#C6F25B', true, 0, current_date);
    raise exception 'FAIL: a goal date that isn''t a month';
  exception when check_violation then null;
  end;
  begin
    perform public.money_create_goal('Bad', 1000, null, '#C6F25B', true, 0, current_date - 30);
    raise exception 'FAIL: a goal made on another day';
  exception when invalid_parameter_value then null;
  end;
  for i in 3..20 loop
    perform public.money_create_goal('Goal ' || i, 1000, null, '#A3A6AB', false, 0, current_date);
  end loop;
  begin
    perform public.money_create_goal('Goal 21', 1000, null, '#A3A6AB', false, 0, current_date);
    raise exception 'FAIL: a 21st goal';
  exception when sqlstate 'MG001' then null;
  end;
  -- Undo of a deleted goal keeps the cap.
  update public.money_goals set deleted_at = now() where name = 'Goal 20';
  perform public.money_create_goal('Goal 21', 1000, null, '#A3A6AB', false, 0, current_date);
  begin
    update public.money_goals set deleted_at = null where name = 'Goal 20';
    raise exception 'FAIL: a deleted goal restored past the cap';
  exception when sqlstate 'MG001' then null;
  end;
  update public.money_goals set deleted_at = now() where name like 'Goal %';
  begin
    insert into public.money_goals (name, target_cents, color) values ('X', 1000, '#C6F25B');
    raise exception 'FAIL: goals insertable without money_create_goal';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.money_goals set user_id = '00000000-0000-4000-8000-0000000000e5' where id = g1;
    raise exception 'FAIL: user_id is a client column on goals';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.money_goal_entries (goal_id, amount_cents, occurred_on, period_id)
    values (g1, 100, current_date, partner_period);
    raise exception 'FAIL: period_id is a client column on goal entries';
  exception when insufficient_privilege then null;
  end;

  -- Salary arrived with its split: within the savings, live own goals, each once.
  p := public.money_start_period(current_date - 2, 300000, 40000,
    array[g1, g2], array[20000, 10000]);
  select count(*), min(occurred_on) into n, v_day from public.money_goal_entries
  where period_id = p;
  if n <> 2 or v_day <> current_date - 2 then
    raise exception 'FAIL: the payday split saved % entries on %', n, v_day;
  end if;
  begin
    perform public.money_set_period_split(p, array[g1], array[50000]);
    raise exception 'FAIL: a split above the savings';
  exception when sqlstate 'MG002' then null;
  end;
  begin
    perform public.money_set_period_split(p, array[g1, g1], array[1000, 1000]);
    raise exception 'FAIL: a goal twice in a split';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.money_set_period_split(p, array[g1], array[0]);
    raise exception 'FAIL: a zero share';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.money_set_period_split(p, array[partner_goal], array[1000]);
    raise exception 'FAIL: the partner''s goal in a1''s split';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_start_period(current_date - 3, 300000, 0, '{}', '{}');
    raise exception 'FAIL: a salary before the current period';
  exception when sqlstate 'MP001' then null;
  end;
  begin
    perform public.money_start_period(current_date - 2, 300000, 0, '{}', '{}');
    raise exception 'FAIL: two salaries on one day';
  exception when unique_violation then null;
  end;
  -- A payday's entries go only with its salary.
  delete from public.money_goal_entries where period_id = p;
  select count(*) into n from public.money_goal_entries where period_id = p;
  if n <> 2 then raise exception 'FAIL: a payday entry deleted directly'; end if;

  -- Editing the salary moves its split to the new day; savings can't drop below it.
  perform public.money_update_period(p, current_date - 1, 300000, 30000, array[g1], array[10000]);
  select count(*), min(occurred_on), sum(amount_cents) into n, v_day, v_sum
  from public.money_goal_entries where period_id = p;
  if n <> 1 or v_day <> current_date - 1 or v_sum <> 10000 then
    raise exception 'FAIL: the edited split is % entries on % (%)', n, v_day, v_sum;
  end if;
  begin
    perform public.money_update_period(p, current_date - 1, 300000, 5000, array[g1], array[10000]);
    raise exception 'FAIL: savings below the split';
  exception when sqlstate 'MG002' then null;
  end;

  -- A deleted goal's payday share survives an edit of the salary (its Undo needs it).
  perform public.money_set_period_split(p, array[g1, g2], array[10000, 5000]);
  update public.money_goals set deleted_at = now() where id = g2;
  perform public.money_update_period(p, current_date - 1, 300000, 30000, array[g1], array[10000]);
  update public.money_goals set deleted_at = null where id = g2;
  select count(*) into n from public.money_goal_entries where period_id = p and goal_id = g2;
  if n <> 1 then raise exception 'FAIL: editing a salary dropped a deleted goal''s share'; end if;
  perform public.money_set_period_split(p, array[g1], array[10000]);

  -- Delete (soft) and Undo: the same id and split, while the day is free.
  perform public.money_delete_period(p);
  select count(*) into n from public.money_periods where id = p;
  if n <> 0 then raise exception 'FAIL: a deleted salary is still visible'; end if;
  select count(*) into n from public.money_goal_entries where period_id = p;
  if n <> 0 then raise exception 'FAIL: a deleted salary''s split is still visible'; end if;
  begin
    perform public.money_delete_period(p);
    raise exception 'FAIL: a salary deleted twice';
  exception when no_data_found then null;
  end;
  begin
    perform public.money_update_period(p, current_date - 1, 300000, 0, '{}', '{}');
    raise exception 'FAIL: a deleted salary was edited';
  exception when no_data_found then null;
  end;
  perform public.money_restore_period(p);
  select count(*) into n from public.money_goal_entries where period_id = p;
  if n <> 1 then raise exception 'FAIL: Undo brought back % split entries', n; end if;
  perform public.money_delete_period(p);
  q := public.money_start_period(current_date - 1, 300000, 0, '{}', '{}');
  begin
    perform public.money_restore_period(p);
    raise exception 'FAIL: a salary restored onto a taken day';
  exception when unique_violation then null;
  end;
  perform public.money_delete_period(q);
  perform public.money_restore_period(p);
  begin
    perform public.money_restore_period(p);
    raise exception 'FAIL: a live salary restored';
  exception when no_data_found then null;
  end;

  -- A deleted goal takes no money.
  update public.money_goals set deleted_at = now() where id = g2;
  begin
    insert into public.money_goal_entries (goal_id, amount_cents, occurred_on)
    values (g2, 100, current_date);
    raise exception 'FAIL: money into a deleted goal';
  exception when no_data_found then null;
  end;
  update public.money_goals set deleted_at = null where id = g2;
  insert into public.money_goal_entries (goal_id, amount_cents, occurred_on)
  values (g2, -100, current_date);
  delete from public.money_goal_entries where goal_id = g2 and period_id is null;
  select count(*) into n from public.money_goal_entries where goal_id = g2 and period_id is null;
  if n <> 0 then raise exception 'FAIL: Add money''s Undo didn''t delete'; end if;

  -- Accounts: one balance per day, live accounts only, up to 20.
  insert into public.money_accounts (name) values ('Bank') returning id into acc;
  insert into public.money_account_balances (account_id, balance_cents, as_of)
  values (acc, -35000, current_date);
  begin
    insert into public.money_account_balances (account_id, balance_cents, as_of)
    values (acc, 1, current_date);
    raise exception 'FAIL: two balances on one day';
  exception when unique_violation then null;
  end;
  update public.money_account_balances set balance_cents = 120000 where account_id = acc;
  begin
    update public.money_account_balances set as_of = current_date - 1 where account_id = acc;
    raise exception 'FAIL: as_of is updatable';
  exception when insufficient_privilege then null;
  end;
  update public.money_accounts set deleted_at = now() where id = acc;
  begin
    insert into public.money_account_balances (account_id, balance_cents, as_of)
    values (acc, 1, current_date - 1);
    raise exception 'FAIL: a balance on a deleted account';
  exception when no_data_found then null;
  end;
  for i in 1..20 loop
    insert into public.money_accounts (name) values ('Account ' || i);
  end loop;
  begin
    insert into public.money_accounts (name) values ('Account 21');
    raise exception 'FAIL: a 21st account';
  exception when sqlstate 'MA001' then null;
  end;
  begin
    update public.money_accounts set deleted_at = null where id = acc;
    raise exception 'FAIL: a deleted account restored past the cap';
  exception when sqlstate 'MA001' then null;
  end;
  begin
    insert into public.money_accounts (name, user_id)
    values ('X', '00000000-0000-4000-8000-0000000000e5');
    raise exception 'FAIL: user_id is a client column on accounts';
  exception when insufficient_privilege then null;
  end;

  -- The coach summary: null until opted in; own goals and totals, no notes.
  if public.money_coach_summary() is not null then
    raise exception 'FAIL: the coach summary before opting in';
  end if;
  insert into public.money_transactions (kind, amount_cents, category_id, note, occurred_on)
  select 'expense', 1500, id, 'ZZ-SECRET-NOTE', current_date
  from public.money_categories where is_other;
  update public.money_settings set coach_access = true;
  s := public.money_coach_summary();
  if s is null or jsonb_array_length(s -> 'goals') <> 2
     or jsonb_array_length(s -> 'periods') < 1 then
    raise exception 'FAIL: the coach summary is %', s;
  end if;
  if s::text like '%Partner%' or s::text like '%ZZ-SECRET%' or s::text like '%"note%'
     or s ? 'salary' or s::text like '%balance%' then
    raise exception 'FAIL: the coach summary leaks notes or the partner''s data: %', s;
  end if;
end $$;
reset role;

do $$
declare n int;
begin
  select count(*) into n from public.money_goals
  where id = '00000000-0000-4000-8000-0000000030a1' and name = 'Partner trip';
  if n <> 1 then raise exception 'FAIL: the partner''s goal changed'; end if;
  select count(*) into n from public.money_goal_entries
  where id = '00000000-0000-4000-8000-0000000030a2';
  if n <> 1 then raise exception 'FAIL: the partner''s goal entry was deleted'; end if;
  select count(*) into n from public.money_settings
  where user_id = '00000000-0000-4000-8000-0000000000e5' and coach_access;
  if n <> 1 then raise exception 'FAIL: a1 changed the partner''s coach setting'; end if;
  select count(*) into n from public.money_account_balances
  where id = '00000000-0000-4000-8000-0000000030b2' and balance_cents = 100000;
  if n <> 1 then raise exception 'FAIL: the partner''s balance changed'; end if;
  -- Make a1's deleted salaries older than a day: the next delete purges them.
  update public.money_periods set deleted_at = now() - interval '2 days'
  where user_id = '00000000-0000-4000-8000-0000000000a1' and deleted_at is not null;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
begin
  perform public.money_delete_period(public.money_start_period(current_date, 1000, 0, '{}', '{}'));
end $$;
reset role;

do $$
declare n int;
begin
  select count(*) into n from public.money_periods
  where user_id = '00000000-0000-4000-8000-0000000000a1'
    and deleted_at < now() - interval '1 day';
  if n <> 0 then raise exception 'FAIL: % old deleted salaries were not purged', n; end if;
  select count(*) into n from public.money_periods
  where user_id = '00000000-0000-4000-8000-0000000000a1' and deleted_at is not null;
  if n <> 1 then raise exception 'FAIL: % recently deleted salaries (expected 1)', n; end if;
  select count(*) into n from public.money_periods
  where id = '00000000-0000-4000-8000-0000000030c1';
  if n <> 1 then raise exception 'FAIL: a1''s purge removed the partner''s deleted salary'; end if;
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000c3","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
begin
  perform public.money_create_goal('X', 1000, null, '#C6F25B', true, 0, current_date);
  raise exception 'FAIL: a spoofed email called money_create_goal';
exception when insufficient_privilege then null;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  begin
    perform public.money_start_period(current_date, 1000, 0, '{}', '{}');
    raise exception 'FAIL: an outsider called money_start_period';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.money_restore_period(gen_random_uuid());
    raise exception 'FAIL: an outsider called money_restore_period';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.money_goals;
  if n <> 0 then raise exception 'FAIL: an outsider sees % goals', n; end if;
  select count(*) into n from public.money_accounts;
  if n <> 0 then raise exception 'FAIL: an outsider sees % accounts', n; end if;
  begin
    insert into public.money_accounts (name) values ('X');
    raise exception 'FAIL: an outsider added an account';
  exception when insufficient_privilege then null;
  end;
  if public.money_coach_summary() is not null then
    raise exception 'FAIL: an outsider got a coach summary';
  end if;
end $$;
reset role;

set local role anon;
do $$
begin
  perform public.money_coach_summary();
  raise exception 'FAIL: anon can call money_coach_summary';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  perform public.money_delete_period(gen_random_uuid());
  raise exception 'FAIL: anon can call money_delete_period';
exception when insufficient_privilege then null;
end $$;
reset role;

-- 31. Plan: per-user spaces on the profile (at least one on, a start space that is on,
--     the new accents) and plan items with their day marks. The partner (e5) has an
--     item and a done day; a1 must not see, change or mark them. Field checks; no
--     hard delete; plan_edit_one_day only on the caller's own live repeating item;
--     outsider, spoofed email and anon get nothing.
insert into public.plan_items (id, user_id, title, color, date, start_time, end_time,
                               repeat_kind, repeat_weekdays)
values ('00000000-0000-4000-8000-0000000031a1', '00000000-0000-4000-8000-0000000000e5',
        'Partner yoga', '#B28CFF', current_date, '10:00', '11:00', 'weekly', '{2,6}');
insert into public.plan_occurrences (item_id, user_id, day, state)
values ('00000000-0000-4000-8000-0000000031a1', '00000000-0000-4000-8000-0000000000e5',
        current_date, 'done');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000a1","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare
  n int; v_enabled text[]; v_start text; walk uuid; once uuid; copy uuid;
  weekly uuid; monthly uuid;
  partner_item constant uuid := '00000000-0000-4000-8000-0000000031a1';
begin
  -- Existing profiles: Health, Life and Money on, Plan off, reopen where left off.
  select enabled_spaces, start_space into v_enabled, v_start
  from public.profiles where user_id = auth.uid();
  if v_enabled <> '{health,life,money}' or v_start <> 'last' then
    raise exception 'FAIL: profile space defaults are % / %', v_enabled, v_start;
  end if;

  update public.profiles set enabled_spaces = '{health,plan}', start_space = 'plan'
  where user_id = auth.uid();
  update public.profiles set theme = 'pink' where user_id = auth.uid();
  update public.profiles set theme = 'purple' where user_id = auth.uid();
  begin
    update public.profiles set enabled_spaces = '{}' where user_id = auth.uid();
    raise exception 'FAIL: every space turned off';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set enabled_spaces = '{health,budget}' where user_id = auth.uid();
    raise exception 'FAIL: an unknown space';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set enabled_spaces = '{health}' where user_id = auth.uid();
    raise exception 'FAIL: the start space (plan) turned off';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set start_space = 'money' where user_id = auth.uid();
    raise exception 'FAIL: a start space that is off';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set theme = 'teal' where user_id = auth.uid();
    raise exception 'FAIL: an unknown accent';
  exception when check_violation then null;
  end;
  update public.profiles set enabled_spaces = '{health,life,money}', start_space = 'last'
  where user_id = auth.uid();

  -- Items: field checks.
  insert into public.plan_items (title, color, date, start_time, end_time, repeat_kind)
  values ('Walk', '#5BE08A', '2026-12-01', '07:30', '08:00', 'daily') returning id into walk;
  insert into public.plan_items (title, color, date, all_day)
  values ('Birthday', '#FF5FA2', '2026-12-16', true) returning id into once;
  begin
    insert into public.plan_items (title, color, date, all_day) values (' Padded', '#FF5FA2', current_date, true);
    raise exception 'FAIL: an untrimmed title';
  exception when check_violation then null;
  end;
  begin
    insert into public.plan_items (title, color, date, all_day) values (repeat('x', 81), '#FF5FA2', current_date, true);
    raise exception 'FAIL: an 81-character title';
  exception when check_violation then null;
  end;
  begin
    insert into public.plan_items (title, color, date, all_day) values ('Red', '#FF0000', current_date, true);
    raise exception 'FAIL: a colour outside the palette';
  exception when check_violation then null;
  end;
  begin
    insert into public.plan_items (title, color, date, all_day, start_time, end_time)
    values ('X', '#FF5FA2', current_date, true, '10:00', '11:00');
    raise exception 'FAIL: times on an all-day item';
  exception when check_violation then null;
  end;
  begin
    insert into public.plan_items (title, color, date, start_time, end_time)
    values ('X', '#FF5FA2', current_date, '11:00', '10:00');
    raise exception 'FAIL: an end before the start';
  exception when check_violation then null;
  end;
  begin
    insert into public.plan_items (title, color, date, start_time)
    values ('X', '#FF5FA2', current_date, '11:00');
    raise exception 'FAIL: a timed item without an end';
  exception when check_violation then null;
  end;
  begin
    insert into public.plan_items (title, color, date, all_day, repeat_kind)
    values ('X', '#FF5FA2', current_date, true, 'weekly');
    raise exception 'FAIL: weekly without weekdays';
  exception when check_violation then null;
  end;
  begin
    insert into public.plan_items (title, color, date, all_day, repeat_kind, repeat_weekdays)
    values ('X', '#FF5FA2', current_date, true, 'weekly', '{8}');
    raise exception 'FAIL: weekday 8';
  exception when check_violation then null;
  end;
  begin
    insert into public.plan_items (title, color, date, all_day, repeat_kind, repeat_weekdays)
    values ('X', '#FF5FA2', current_date, true, 'daily', '{1}');
    raise exception 'FAIL: weekdays on a daily item';
  exception when check_violation then null;
  end;
  begin
    insert into public.plan_items (title, color, date, all_day, repeat_kind, repeat_until)
    values ('X', '#FF5FA2', '2026-12-10', true, 'daily', '2026-12-09');
    raise exception 'FAIL: a repeat ending before it starts';
  exception when check_violation then null;
  end;
  begin
    insert into public.plan_items (title, color, date, all_day, repeat_until)
    values ('X', '#FF5FA2', '2026-12-10', true, '2026-12-20');
    raise exception 'FAIL: repeat_until on a one-off item';
  exception when check_violation then null;
  end;
  begin
    insert into public.plan_items (user_id, title, color, date, all_day)
    values ('00000000-0000-4000-8000-0000000000e5', 'X', '#FF5FA2', current_date, true);
    raise exception 'FAIL: an item for the partner (user_id is not a client column)';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.plan_items set created_at = now() where id = walk;
    raise exception 'FAIL: created_at as a client column';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.plan_items where id = once;
    raise exception 'FAIL: a hard delete';
  exception when insufficient_privilege then null;
  end;
  update public.plan_items set deleted_at = now() where id = once;
  update public.plan_items set deleted_at = null where id = once;

  -- The partner's item and day: invisible, unchangeable, not markable.
  select count(*) into n from public.plan_items where id = partner_item;
  if n <> 0 then raise exception 'FAIL: read the partner''s item'; end if;
  select count(*) into n from public.plan_occurrences where item_id = partner_item;
  if n <> 0 then raise exception 'FAIL: read the partner''s day marks'; end if;
  update public.plan_items set title = 'Hacked', deleted_at = now() where id = partner_item;
  update public.plan_occurrences set state = 'skipped' where item_id = partner_item;
  delete from public.plan_occurrences where item_id = partner_item;
  begin
    insert into public.plan_occurrences (item_id, day, state)
    values (partner_item, current_date + 1, 'skipped');
    raise exception 'FAIL: a day mark on the partner''s item';
  exception when foreign_key_violation then null;
  end;
  if public.plan_edit_one_day(partner_item, current_date, 'Hacked', '#FF5FA2', current_date, true) is not null then
    raise exception 'FAIL: plan_edit_one_day on the partner''s item';
  end if;

  -- Day marks: done / skipped only, one per item and day.
  insert into public.plan_occurrences (item_id, day, state) values (walk, '2026-12-02', 'done');
  update public.plan_occurrences set state = 'skipped' where item_id = walk and day = '2026-12-02';
  begin
    insert into public.plan_occurrences (item_id, day, state) values (walk, '2026-12-02', 'done');
    raise exception 'FAIL: two marks on one day';
  exception when unique_violation then null;
  end;
  begin
    insert into public.plan_occurrences (item_id, day, state) values (walk, '2026-12-03', 'maybe');
    raise exception 'FAIL: an unknown day state';
  exception when check_violation then null;
  end;
  begin
    update public.plan_occurrences set day = '2026-12-04' where item_id = walk;
    raise exception 'FAIL: day as an updatable column';
  exception when insufficient_privilege then null;
  end;
  delete from public.plan_occurrences where item_id = walk and day = '2026-12-02';

  -- "Only this day": the day skipped and a one-off copy, in one go.
  copy := public.plan_edit_one_day(walk, '2026-12-05', 'Late walk', '#5BE08A', '2026-12-05',
                                   false, null, '19:00', '19:30');
  if copy is null then raise exception 'FAIL: plan_edit_one_day on a1''s own item'; end if;
  select count(*) into n from public.plan_occurrences
  where item_id = walk and day = '2026-12-05' and state = 'skipped';
  if n <> 1 then raise exception 'FAIL: the edited day was not skipped'; end if;
  select count(*) into n from public.plan_items
  where id = copy and repeat_kind = 'none' and start_time = '19:00' and title = 'Late walk';
  if n <> 1 then raise exception 'FAIL: the one-off copy is wrong'; end if;
  if public.plan_edit_one_day(walk, '2026-11-30', 'X', '#5BE08A', '2026-11-30', true) is not null then
    raise exception 'FAIL: plan_edit_one_day before the item starts';
  end if;
  if public.plan_edit_one_day(once, '2026-12-16', 'X', '#5BE08A', '2026-12-16', true) is not null then
    raise exception 'FAIL: plan_edit_one_day on a one-off item';
  end if;
  begin
    perform public.plan_edit_one_day(walk, '2026-12-06', 'X', '#FF0000', '2026-12-06', true);
    raise exception 'FAIL: plan_edit_one_day with a colour outside the palette';
  exception when check_violation then null;
  end;

  -- Only the item's own days, once each; a done day stays done on its copy.
  if public.plan_edit_one_day(walk, '2026-12-05', 'X', '#5BE08A', '2026-12-05', true) is not null then
    raise exception 'FAIL: plan_edit_one_day twice on one day';
  end if;
  insert into public.plan_items (title, color, date, all_day, repeat_kind, repeat_weekdays)
  values ('Swim', '#7CC4FF', '2026-12-07', true, 'weekly', '{1,3}') returning id into weekly;
  if public.plan_edit_one_day(weekly, '2026-12-08', 'X', '#7CC4FF', '2026-12-08', true) is not null then
    raise exception 'FAIL: plan_edit_one_day on a weekday the item skips';
  end if;
  insert into public.plan_occurrences (item_id, day, state) values (weekly, '2026-12-09', 'done');
  copy := public.plan_edit_one_day(weekly, '2026-12-09', 'Swim late', '#7CC4FF', '2026-12-10', true);
  select count(*) into n from public.plan_occurrences
  where (item_id = weekly and day = '2026-12-09' and state = 'skipped')
     or (item_id = copy and day = '2026-12-10' and state = 'done');
  if n <> 2 then raise exception 'FAIL: a done day did not carry over to its copy'; end if;
  insert into public.plan_items (title, color, date, all_day, repeat_kind)
  values ('Rent day', '#FFD23F', '2027-01-31', true, 'monthly') returning id into monthly;
  if public.plan_edit_one_day(monthly, '2027-02-27', 'X', '#FFD23F', '2027-02-27', true) is not null then
    raise exception 'FAIL: plan_edit_one_day on a day a monthly item skips';
  end if;
  if public.plan_edit_one_day(monthly, '2027-02-28', 'X', '#FFD23F', '2027-02-28', true) is null then
    raise exception 'FAIL: the 31st falls on February''s last day';
  end if;
  update public.plan_items set repeat_until = '2027-03-01' where id = monthly;
  if public.plan_edit_one_day(monthly, '2027-03-31', 'X', '#FFD23F', '2027-03-31', true) is not null then
    raise exception 'FAIL: plan_edit_one_day after repeat_until';
  end if;
  update public.plan_items set deleted_at = now() where id = weekly;
  if public.plan_edit_one_day(weekly, '2026-12-14', 'X', '#7CC4FF', '2026-12-14', true) is not null then
    raise exception 'FAIL: plan_edit_one_day on a deleted item';
  end if;

  -- A mark on the partner's own marked day, and a mark that names its owner.
  begin
    insert into public.plan_occurrences (item_id, day, state) values (partner_item, current_date, 'done');
    raise exception 'FAIL: a day mark on the partner''s marked day';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.plan_occurrences (item_id, user_id, day, state)
    values (walk, '00000000-0000-4000-8000-0000000000e5', '2026-12-20', 'done');
    raise exception 'FAIL: user_id as a client column on day marks';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- The partner's rows are untouched.
do $$
declare n int;
begin
  select count(*) into n from public.plan_items
  where id = '00000000-0000-4000-8000-0000000031a1' and title = 'Partner yoga' and deleted_at is null;
  if n <> 1 then raise exception 'FAIL: the partner''s item changed'; end if;
  select count(*) into n from public.plan_occurrences
  where item_id = '00000000-0000-4000-8000-0000000031a1' and state = 'done';
  if n <> 1 then raise exception 'FAIL: the partner''s day mark changed'; end if;
end $$;

-- Spoofed email and outsider: no rows, no writes, no copies.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000c3","email":"rls-allowed@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.plan_items;
  if n <> 0 then raise exception 'FAIL: a spoofed email sees % plan items', n; end if;
  begin
    insert into public.plan_items (title, color, date, all_day) values ('X', '#FF5FA2', current_date, true);
    raise exception 'FAIL: a spoofed email added a plan item';
  exception when insufficient_privilege then null;
  end;
  if public.plan_edit_one_day('00000000-0000-4000-8000-0000000031a1', current_date, 'X',
                              '#FF5FA2', current_date, true) is not null then
    raise exception 'FAIL: a spoofed email used plan_edit_one_day';
  end if;
end $$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000000b2","email":"rls-outsider@example.test","role":"authenticated"}';
do $$
declare n int;
begin
  select count(*) into n from public.plan_items;
  if n <> 0 then raise exception 'FAIL: an outsider sees % plan items', n; end if;
  select count(*) into n from public.plan_occurrences;
  if n <> 0 then raise exception 'FAIL: an outsider sees % day marks', n; end if;
  begin
    insert into public.plan_items (title, color, date, all_day) values ('X', '#FF5FA2', current_date, true);
    raise exception 'FAIL: an outsider added a plan item';
  exception when insufficient_privilege then null;
  end;
  if public.plan_edit_one_day('00000000-0000-4000-8000-0000000031a1', current_date, 'X',
                              '#FF5FA2', current_date, true) is not null then
    raise exception 'FAIL: an outsider used plan_edit_one_day';
  end if;
end $$;
reset role;

set local role anon;
do $$
begin
  begin
    perform 1 from public.plan_items;
    raise exception 'FAIL: anon can query plan_items';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.plan_occurrences;
    raise exception 'FAIL: anon can query plan_occurrences';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.plan_edit_one_day(gen_random_uuid(), current_date, 'X', '#FF5FA2', current_date, true);
    raise exception 'FAIL: anon can call plan_edit_one_day';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$
begin
  if has_function_privilege('public',
       'public.plan_edit_one_day(uuid, date, text, text, date, boolean, text, time, time)',
       'execute') then
    raise exception 'FAIL: PUBLIC can execute plan_edit_one_day';
  end if;
  if exists (select 1 from pg_proc where oid = 'public.plan_edit_one_day(uuid, date, text, text, date, boolean, text, time, time)'::regprocedure
             and (prosecdef or not coalesce('search_path=""' = any (proconfig), false))) then
    raise exception 'FAIL: plan_edit_one_day must be security invoker with an empty search_path';
  end if;
end $$;

do $$ begin raise notice 'RLS check passed'; end $$;

rollback;
