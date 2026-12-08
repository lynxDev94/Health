-- Phase 2b: programs (each with weekly targets and a weekly template), routines and
-- planned sessions.
--
-- Same conventions as the workout tables: user_id on every row (default auth.uid()),
-- an "own rows" RLS policy with is_allowed(), column grants, and security-invoker
-- validation triggers. A lookup in a trigger only sees rows RLS allows the caller, so a
-- reference to another user's program or routine is "not found" and rejected (42501).
-- Ownership checks are inlined per trigger: a shared helper would need an execute grant.

-- Programs: named plans ("Push/Pull 4×"). Exactly one is active per user (the app creates
-- the first one from the defaults).
create table public.programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index programs_user_name_idx on public.programs (user_id, lower(btrim(name)));
create unique index programs_one_active_idx on public.programs (user_id) where is_active;

-- Weekly targets: one row per program.
create table public.weekly_targets (
  program_id uuid primary key references public.programs (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  strength_sessions smallint not null default 3 check (strength_sessions between 0 and 14),
  conditioning_sessions smallint not null default 3 check (conditioning_sessions between 0 and 14),
  mobility_sessions smallint not null default 1 check (mobility_sessions between 0 and 14),
  load_target integer not null default 650 check (load_target between 0 and 10000),
  push_target smallint not null default 2 check (push_target between 0 and 7),
  pull_target smallint not null default 2 check (pull_target between 0 and 7),
  squat_target smallint not null default 2 check (squat_target between 0 and 7),
  hinge_target smallint not null default 2 check (hinge_target between 0 and 7),
  updated_at timestamptz not null default now()
);

-- Routines: a named, ordered list of exercises with targets ("Push day"). Shared by all
-- of the user's programs.
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  type text not null
    check (type in ('gym', 'kettlebell', 'boxing', 'youtube', 'conditioning', 'mobility')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index routines_user_name_idx on public.routines (user_id, lower(btrim(name)));

create table public.routine_exercises (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.routines (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id text not null references public.exercises (id),
  position smallint not null check (position between 0 and 99),
  target_sets smallint not null check (target_sets between 1 and 20),
  target_reps smallint not null check (target_reps between 1 and 100),
  rest_seconds smallint check (rest_seconds between 0 and 600),
  unique (routine_id, position) deferrable initially deferred
);

-- A program's weekly template: what each weekday usually holds. type null = rest day.
create table public.weekly_template_days (
  program_id uuid not null references public.programs (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  type text
    check (type in ('gym', 'kettlebell', 'boxing', 'youtube', 'conditioning', 'mobility')),
  title text check (char_length(title) <= 60),
  routine_id uuid references public.routines (id) on delete set null,
  minutes smallint check (minutes between 5 and 300),
  note text check (char_length(note) <= 120),
  primary key (program_id, weekday)
);

-- Planned sessions: one per user and date. Generated from the active program's template
-- (source 'template'), changed by hand ('edited'), by a day swap ('swapped') or by moving
-- a missed session to another day ('moved').
create table public.planned_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- the user's local calendar day
  date date not null,
  -- the program whose template generated it (kept for regeneration on a program switch)
  program_id uuid references public.programs (id) on delete set null,
  type text
    check (type in ('gym', 'kettlebell', 'boxing', 'youtube', 'conditioning', 'mobility')),
  title text check (char_length(title) <= 60),
  routine_id uuid references public.routines (id) on delete set null,
  minutes smallint check (minutes between 5 and 300),
  note text check (char_length(note) <= 120),
  source text not null default 'template'
    check (source in ('template', 'edited', 'swapped', 'moved')),
  -- 'skipped': the user chose to skip a missed day; 'moved': it went to another day
  status text not null default 'planned' check (status in ('planned', 'skipped', 'moved')),
  -- set once the "missed session" prompt was answered, so it is asked only once
  missed_handled_at timestamptz,
  -- what was planned before a swap or move: {type, title, routine_id, minutes}
  swapped_from jsonb check (
    swapped_from is null
    or (jsonb_typeof(swapped_from) = 'object' and pg_column_size(swapped_from) <= 1024)
  ),
  swap_reason text
    check (swap_reason in ('gym_busy', 'at_home', 'low_energy', 'short_on_time')),
  -- a swap's suggested change: train this family lighter on this day
  lighten_family text check (lighten_family in ('push', 'pull', 'squat', 'hinge')),
  lighten_pct smallint check (lighten_pct between 50 and 95),
  created_at timestamptz not null default now(),
  unique (user_id, date),
  constraint planned_sessions_lighten check ((lighten_family is null) = (lighten_pct is null))
);

-- Sessions remember the plan and routine they came from; their exercises can carry a
-- target weight (from the progression rule) and a rest time (from the routine).
alter table public.workout_sessions
  add column routine_id uuid references public.routines (id) on delete set null,
  add column planned_session_id uuid references public.planned_sessions (id) on delete set null;

create index workout_sessions_user_routine_idx
  on public.workout_sessions (user_id, routine_id, started_at desc)
  where routine_id is not null;
create index workout_sessions_planned_idx
  on public.workout_sessions (planned_session_id)
  where planned_session_id is not null;

alter table public.session_exercises
  add column target_weight_kg numeric(6, 2) check (target_weight_kg between 0 and 1000),
  add column rest_seconds smallint check (rest_seconds between 0 and 600);

-- Validation.

create or replace function public.programs_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.programs where user_id = new.user_id) >= 10 then
    raise exception 'at most 10 programs' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger programs_validate
  before insert on public.programs
  for each row execute function public.programs_validate();

create or replace function public.routines_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.routines where user_id = new.user_id) >= 100 then
    raise exception 'at most 100 routines' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger routines_validate
  before insert on public.routines
  for each row execute function public.routines_validate();

create or replace function public.program_child_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.programs where id = new.program_id and user_id = new.user_id
  ) then
    raise exception 'program not found' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger weekly_targets_validate
  before insert or update on public.weekly_targets
  for each row execute function public.program_child_validate();

create or replace function public.weekly_template_days_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.programs where id = new.program_id and user_id = new.user_id
  ) then
    raise exception 'program not found' using errcode = '42501';
  end if;
  if new.routine_id is not null and not exists (
    select 1 from public.routines where id = new.routine_id and user_id = new.user_id
  ) then
    raise exception 'routine not found' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger weekly_template_days_validate
  before insert or update on public.weekly_template_days
  for each row execute function public.weekly_template_days_validate();

create or replace function public.routine_exercises_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.routines where id = new.routine_id and user_id = new.user_id
  ) then
    raise exception 'routine not found' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and (
    select count(*) from public.routine_exercises where routine_id = new.routine_id
  ) >= 30 then
    raise exception 'a routine holds at most 30 exercises' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger routine_exercises_validate
  before insert or update on public.routine_exercises
  for each row execute function public.routine_exercises_validate();

create or replace function public.planned_sessions_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.routine_id is not null and not exists (
    select 1 from public.routines where id = new.routine_id and user_id = new.user_id
  ) then
    raise exception 'routine not found' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and new.program_id is not null and not exists (
    select 1 from public.programs where id = new.program_id and user_id = new.user_id
  ) then
    raise exception 'program not found' using errcode = '42501';
  end if;
  -- Plans cover recent history and a few months ahead, nothing further.
  if tg_op = 'INSERT' and (new.date < current_date - 60 or new.date > current_date + 120) then
    raise exception 'planned date out of range' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger planned_sessions_validate
  before insert or update on public.planned_sessions
  for each row execute function public.planned_sessions_validate();

create or replace function public.workout_sessions_refs_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.routine_id is not null and not exists (
    select 1 from public.routines where id = new.routine_id and user_id = new.user_id
  ) then
    raise exception 'routine not found' using errcode = '42501';
  end if;
  if new.planned_session_id is not null and not exists (
    select 1 from public.planned_sessions
    where id = new.planned_session_id and user_id = new.user_id
  ) then
    raise exception 'planned session not found' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger workout_sessions_refs_validate
  before insert on public.workout_sessions
  for each row execute function public.workout_sessions_refs_validate();

-- Finished sessions stay locked, except that deleting a routine or a planned session
-- may clear the link to it (the foreign keys' "on delete set null").
create or replace function public.workout_sessions_lock_finished()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.ended_at is not null then
    if (new.routine_id is null or new.routine_id = old.routine_id)
      and (new.planned_session_id is null or new.planned_session_id = old.planned_session_id)
      and to_jsonb(new) - 'routine_id' - 'planned_session_id'
        = to_jsonb(old) - 'routine_id' - 'planned_session_id' then
      return new;
    end if;
    raise exception 'session is finished' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger programs_updated_at
  before update on public.programs
  for each row execute function public.set_updated_at();

create trigger routines_updated_at
  before update on public.routines
  for each row execute function public.set_updated_at();

create trigger weekly_targets_updated_at
  before update on public.weekly_targets
  for each row execute function public.set_updated_at();

-- Switching the active program in one call: clear first, then set, so the "one active"
-- index never sees two. Security invoker: it only touches the caller's own rows.
create or replace function public.set_active_program(p_program_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.programs where id = p_program_id and user_id = (select auth.uid())
  ) then
    raise exception 'program not found' using errcode = '42501';
  end if;
  update public.programs set is_active = false
  where user_id = (select auth.uid()) and is_active and id <> p_program_id;
  update public.programs set is_active = true
  where id = p_program_id and user_id = (select auth.uid());
end;
$$;

-- Multi-row plan changes run as one transaction each, so a failure never leaves a
-- half-applied swap or move. The rules decide in TypeScript; these only write the
-- result. All are security invoker: RLS and the validation triggers still apply.

-- Saves a day swap: the swapped day, the rest day a session moves to (optional) and
-- the days to train lighter, given as [{"id", "family", "pct"}].
create or replace function public.apply_swap(
  p_day_id uuid,
  -- null (left out) means rest, or no routine, reason, move or change
  p_type text default null,
  p_title text default null,
  p_routine_id uuid default null,
  p_minutes smallint default null,
  p_reason text default null,
  p_move_to_id uuid default null,
  p_lighten jsonb default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  day public.planned_sessions;
  target public.planned_sessions;
  original jsonb;
begin
  select * into day from public.planned_sessions
  where id = p_day_id and user_id = uid and status = 'planned'
  for update;
  if not found then
    raise exception 'planned day not found' using errcode = 'P0002';
  end if;

  if p_move_to_id is not null then
    select * into target from public.planned_sessions
    where id = p_move_to_id and user_id = uid and status = 'planned' and type is null
      and date > day.date
    for update;
    if not found then
      raise exception 'rest day not found' using errcode = 'P0002';
    end if;
    update public.planned_sessions set
      type = day.type, title = day.title, routine_id = day.routine_id,
      minutes = day.minutes, source = 'moved',
      swapped_from = jsonb_build_object('type', target.type, 'title', target.title,
        'routine_id', target.routine_id, 'minutes', target.minutes,
        'moved_from', day.date),
      lighten_family = null, lighten_pct = null
    where id = target.id;
  end if;

  -- Repeated swaps of a day keep the first plan as the original. The routine name is
  -- kept too, so the calendar can still name it if the routine is deleted later.
  original := case
    when day.source = 'swapped' and day.swapped_from is not null
      then day.swapped_from - 'moved_to'
    else jsonb_build_object('type', day.type, 'title', day.title,
      'routine_id', day.routine_id, 'minutes', day.minutes,
      'routine_name', (select name from public.routines where id = day.routine_id))
  end;
  update public.planned_sessions set
    type = p_type, title = p_title, routine_id = p_routine_id, minutes = p_minutes,
    source = 'swapped',
    swapped_from = original || case
      when p_move_to_id is not null then jsonb_build_object('moved_to', target.date)
      else '{}'::jsonb
    end,
    swap_reason = p_reason, lighten_family = null, lighten_pct = null
  where id = day.id;

  -- A lightened day counts as changed by hand: regenerating the plan keeps it.
  update public.planned_sessions p set
    lighten_family = l.family, lighten_pct = l.pct,
    source = case when p.source = 'template' then 'edited' else p.source end
  from jsonb_to_recordset(coalesce(p_lighten, '[]'::jsonb))
    as l(id uuid, family text, pct smallint)
  where p.id = l.id and p.user_id = uid and p.status = 'planned';
end;
$$;

-- "Move to today" for a missed day. Refused (55000) when today already holds a moved
-- session or a workout, so a second move never overwrites the first. When today has
-- its own planned session, the caller must say what happens to it (55006 otherwise):
-- move it to a free (rest) day within the next two weeks, or replace it. Either way
-- today's row keeps it in swapped_from, so the calendar can say where it went.
create or replace function public.move_missed_to_today(
  p_missed_id uuid,
  p_today date,
  p_displace_to uuid default null,
  p_replace boolean default false
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  missed public.planned_sessions;
  today_row public.planned_sessions;
  free_row public.planned_sessions;
  displaced boolean := false;
begin
  select * into missed from public.planned_sessions
  where id = p_missed_id and user_id = uid and date < p_today
    and status = 'planned' and type is not null
  for update;
  if not found then
    raise exception 'missed day not found' using errcode = 'P0002';
  end if;
  select * into today_row from public.planned_sessions
  where user_id = uid and date = p_today
  for update;
  if not found then
    raise exception 'no plan for today' using errcode = 'P0002';
  end if;
  if today_row.source = 'moved' or exists (
    select 1 from public.workout_sessions
    where user_id = uid and (planned_session_id = today_row.id or date = p_today)
  ) then
    raise exception 'today is already taken' using errcode = '55000';
  end if;

  if today_row.type is not null then
    if p_displace_to is not null then
      select * into free_row from public.planned_sessions
      where id = p_displace_to and user_id = uid and status = 'planned' and type is null
        and date > p_today and date <= p_today + 13
      for update;
      if not found then
        raise exception 'free day not found' using errcode = 'P0002';
      end if;
      update public.planned_sessions set
        type = today_row.type, title = today_row.title, routine_id = today_row.routine_id,
        minutes = today_row.minutes, source = 'moved',
        swapped_from = jsonb_build_object('type', null, 'moved_from', p_today),
        lighten_family = null, lighten_pct = null
      where id = free_row.id;
      displaced := true;
    elsif not p_replace then
      raise exception 'today has its own session' using errcode = '55006';
    end if;
  end if;

  update public.planned_sessions set
    type = missed.type, title = missed.title, routine_id = missed.routine_id,
    minutes = missed.minutes, source = 'moved', status = 'planned',
    swapped_from = jsonb_build_object('type', today_row.type, 'title', today_row.title,
      'routine_id', today_row.routine_id, 'minutes', today_row.minutes,
      'routine_name', (select name from public.routines where id = today_row.routine_id),
      'moved_from', missed.date)
      || case when displaced then jsonb_build_object('moved_to', free_row.date)
              else '{}'::jsonb end,
    lighten_family = null, lighten_pct = null
  where id = today_row.id;
  update public.planned_sessions set
    status = 'moved', missed_handled_at = now(),
    swapped_from = jsonb_build_object('moved_to', p_today)
  where id = missed.id;
end;
$$;

-- Swaps a routine exercise with its neighbour in one statement (the unique position
-- constraint is deferred, so no parking slot is needed).
create or replace function public.move_routine_exercise(p_id uuid, p_direction text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  self public.routine_exercises;
  other public.routine_exercises;
begin
  if p_direction not in ('up', 'down') then
    raise exception 'direction must be up or down' using errcode = '22023';
  end if;
  select * into self from public.routine_exercises
  where id = p_id and user_id = uid
  for update;
  if not found then
    raise exception 'exercise not found' using errcode = 'P0002';
  end if;
  select * into other from public.routine_exercises
  where routine_id = self.routine_id and user_id = uid
    and case when p_direction = 'up' then position < self.position
             else position > self.position end
  order by case when p_direction = 'up' then -position else position end
  limit 1
  for update;
  if not found then
    return;
  end if;
  update public.routine_exercises
  set position = case when id = self.id then other.position else self.position end
  where id in (self.id, other.id);
end;
$$;

-- Removes a routine exercise and closes the gap, so positions stay 0..n-1.
create or replace function public.remove_routine_exercise(p_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  removed public.routine_exercises;
begin
  delete from public.routine_exercises
  where id = p_id and user_id = (select auth.uid())
  returning * into removed;
  if not found then
    return;
  end if;
  update public.routine_exercises set position = position - 1
  where routine_id = removed.routine_id and position > removed.position;
end;
$$;

revoke execute on function public.programs_validate() from public, anon, authenticated;
revoke execute on function public.routines_validate() from public, anon, authenticated;
revoke execute on function public.program_child_validate() from public, anon, authenticated;
revoke execute on function public.weekly_template_days_validate() from public, anon, authenticated;
revoke execute on function public.routine_exercises_validate() from public, anon, authenticated;
revoke execute on function public.planned_sessions_validate() from public, anon, authenticated;
revoke execute on function public.workout_sessions_refs_validate() from public, anon, authenticated;
revoke execute on function public.workout_sessions_lock_finished() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.set_active_program(uuid) from public, anon;
grant execute on function public.set_active_program(uuid) to authenticated;
revoke execute on function public.apply_swap(uuid, text, text, uuid, smallint, text, uuid, jsonb)
  from public, anon;
grant execute on function public.apply_swap(uuid, text, text, uuid, smallint, text, uuid, jsonb)
  to authenticated;
revoke execute on function public.move_missed_to_today(uuid, date, uuid, boolean) from public, anon;
grant execute on function public.move_missed_to_today(uuid, date, uuid, boolean) to authenticated;
revoke execute on function public.move_routine_exercise(uuid, text) from public, anon;
grant execute on function public.move_routine_exercise(uuid, text) to authenticated;
revoke execute on function public.remove_routine_exercise(uuid) from public, anon;
grant execute on function public.remove_routine_exercise(uuid) to authenticated;

-- Grants: explicit and minimal. ids, owners and timestamps are set by the database.
revoke all on table public.programs, public.weekly_targets, public.routines,
  public.routine_exercises, public.weekly_template_days, public.planned_sessions
  from anon, authenticated;

grant select, delete on table public.programs to authenticated;
grant insert (name, is_active) on table public.programs to authenticated;
grant update (name, is_active) on table public.programs to authenticated;

grant select on table public.weekly_targets to authenticated;
grant insert (program_id, strength_sessions, conditioning_sessions, mobility_sessions,
  load_target, push_target, pull_target, squat_target, hinge_target)
  on table public.weekly_targets to authenticated;
grant update (strength_sessions, conditioning_sessions, mobility_sessions, load_target,
  push_target, pull_target, squat_target, hinge_target)
  on table public.weekly_targets to authenticated;

grant select, delete on table public.routines to authenticated;
grant insert (name, type) on table public.routines to authenticated;
grant update (name, type) on table public.routines to authenticated;

grant select, delete on table public.routine_exercises to authenticated;
grant insert (routine_id, exercise_id, position, target_sets, target_reps, rest_seconds)
  on table public.routine_exercises to authenticated;
grant update (exercise_id, position, target_sets, target_reps, rest_seconds)
  on table public.routine_exercises to authenticated;

grant select, delete on table public.weekly_template_days to authenticated;
grant insert (program_id, weekday, type, title, routine_id, minutes, note)
  on table public.weekly_template_days to authenticated;
grant update (type, title, routine_id, minutes, note)
  on table public.weekly_template_days to authenticated;

grant select, delete on table public.planned_sessions to authenticated;
grant insert (date, program_id, type, title, routine_id, minutes, note, source)
  on table public.planned_sessions to authenticated;
grant update (type, title, routine_id, minutes, note, source, status, missed_handled_at,
  swapped_from, swap_reason, lighten_family, lighten_pct)
  on table public.planned_sessions to authenticated;

grant insert (routine_id, planned_session_id) on table public.workout_sessions to authenticated;
grant insert (target_weight_kg, rest_seconds) on table public.session_exercises to authenticated;
grant update (target_weight_kg, rest_seconds) on table public.session_exercises to authenticated;

alter table public.programs enable row level security;
alter table public.weekly_targets enable row level security;
alter table public.routines enable row level security;
alter table public.routine_exercises enable row level security;
alter table public.weekly_template_days enable row level security;
alter table public.planned_sessions enable row level security;

create policy "programs: own rows"
  on public.programs for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "weekly_targets: own rows"
  on public.weekly_targets for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "routines: own rows"
  on public.routines for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "routine_exercises: own rows"
  on public.routine_exercises for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "weekly_template_days: own rows"
  on public.weekly_template_days for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "planned_sessions: own rows"
  on public.planned_sessions for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

-- Migrations roll forward only. To undo while building:
--   alter table public.session_exercises drop column target_weight_kg, drop column rest_seconds;
--   alter table public.workout_sessions drop column routine_id, drop column planned_session_id;
--   drop table public.planned_sessions, public.weekly_template_days, public.weekly_targets,
--     public.routine_exercises, public.routines, public.programs;
--   drop function public.apply_swap(uuid, text, text, uuid, smallint, text, uuid, jsonb),
--     public.move_missed_to_today(uuid, date, uuid, boolean), public.move_routine_exercise(uuid, text),
--     public.remove_routine_exercise(uuid);
--   drop function public.set_active_program(uuid), public.workout_sessions_refs_validate(),
--     public.planned_sessions_validate(), public.routine_exercises_validate(),
--     public.weekly_template_days_validate(), public.program_child_validate(),
--     public.programs_validate(), public.routines_validate(), public.set_updated_at();
--   and restore public.workout_sessions_lock_finished() from 20261209000003_workouts.sql.
