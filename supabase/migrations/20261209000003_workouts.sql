-- Workout sessions, the exercises in them, and their sets.
--
-- Ownership is denormalised onto every row (user_id), so each table's RLS is a plain
-- "own rows" check; validation triggers make sure a child row belongs to its parent's owner.

create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null
    check (type in ('gym', 'kettlebell', 'boxing', 'youtube', 'conditioning', 'mobility')),
  -- the user's local calendar day (profiles.timezone), never a UTC date
  date date not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_seconds integer check (duration_seconds between 0 and 86400),
  rpe smallint check (rpe between 1 and 10),
  notes text check (char_length(notes) <= 2000),
  youtube_url text check (
    char_length(youtube_url) <= 500
    and youtube_url ~ '^https://(www\.|m\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)/'
  ),
  -- timed sessions (boxing, kettlebell intervals, conditioning)
  rounds smallint check (rounds between 1 and 100),
  work_seconds integer check (work_seconds between 5 and 3600),
  rest_seconds integer check (rest_seconds between 0 and 3600),
  created_at timestamptz not null default now(),

  constraint workout_sessions_finished check (
    (ended_at is null) = (duration_seconds is null)
    and (ended_at is null or ended_at >= started_at)
  ),
  constraint workout_sessions_timed_fields check (
    (rounds is null) = (work_seconds is null)
    and (rounds is null) = (rest_seconds is null)
  )
);

-- One active (unfinished) session per user.
create unique index workout_sessions_one_active_idx
  on public.workout_sessions (user_id) where ended_at is null;
create index workout_sessions_user_date_idx on public.workout_sessions (user_id, date desc);

create table public.session_exercises (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id text not null references public.exercises (id),
  position smallint not null check (position between 0 and 99),
  note text check (char_length(note) <= 500),
  target_sets smallint check (target_sets between 1 and 20),
  target_reps smallint check (target_reps between 1 and 100),
  created_at timestamptz not null default now(),
  unique (session_id, position) deferrable initially deferred
);

-- "Last time" lookups: latest sessions of an exercise for a user.
create index session_exercises_user_exercise_idx
  on public.session_exercises (user_id, exercise_id, created_at desc);

create table public.sets (
  id uuid primary key default gen_random_uuid(),
  session_exercise_id uuid not null references public.session_exercises (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  set_number smallint not null check (set_number between 1 and 50),
  weight_kg numeric(6, 2) check (weight_kg between 0 and 1000),
  reps smallint check (reps between 0 and 1000),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  unique (session_exercise_id, set_number)
);

-- (session_id, position) and (session_exercise_id, set_number) unique constraints also
-- serve the per-parent lookups, so no separate indexes on those columns.

-- Validation (security invoker: sees only what RLS allows the caller).

create or replace function public.workout_sessions_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Local "today" can be one day ahead of the server's UTC date, never more.
  if new.date > current_date + 1 or new.date < current_date - 7 then
    raise exception 'session date out of range' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Insert only: date has no update grant.
create trigger workout_sessions_validate
  before insert on public.workout_sessions
  for each row execute function public.workout_sessions_validate();

create or replace function public.session_exercises_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  s record;
begin
  select user_id, ended_at into s from public.workout_sessions where id = new.session_id;
  if not found then
    raise exception 'session not found' using errcode = '23503';
  end if;
  if s.user_id <> new.user_id then
    raise exception 'cannot add to another user''s session' using errcode = '42501';
  end if;
  if s.ended_at is not null then
    raise exception 'session is finished' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger session_exercises_validate
  before insert or update on public.session_exercises
  for each row execute function public.session_exercises_validate();

create or replace function public.sets_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  s record;
begin
  select se.user_id, ws.ended_at into s
  from public.session_exercises se
  join public.workout_sessions ws on ws.id = se.session_id
  where se.id = new.session_exercise_id;
  if not found then
    raise exception 'session exercise not found' using errcode = '23503';
  end if;
  if s.user_id <> new.user_id then
    raise exception 'cannot log a set on another user''s session' using errcode = '42501';
  end if;
  if s.ended_at is not null then
    raise exception 'session is finished' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger sets_validate
  before insert or update on public.sets
  for each row execute function public.sets_validate();

-- A finished session is history (progression and load read it): it can't be reopened or
-- changed, only deleted. Child rows are locked by the triggers above; deleting a session
-- still cascades to them.
create or replace function public.workout_sessions_lock_finished()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.ended_at is not null then
    raise exception 'session is finished' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger workout_sessions_lock_finished
  before update on public.workout_sessions
  for each row execute function public.workout_sessions_lock_finished();

revoke execute on function public.workout_sessions_lock_finished() from public, anon, authenticated;
revoke execute on function public.workout_sessions_validate() from public, anon, authenticated;
revoke execute on function public.session_exercises_validate() from public, anon, authenticated;
revoke execute on function public.sets_validate() from public, anon, authenticated;

-- Grants: explicit and minimal. ids, owners and timestamps are set by the database.
revoke all on table public.workout_sessions, public.session_exercises, public.sets
  from anon, authenticated;

grant select, delete on table public.workout_sessions to authenticated;
grant insert (type, date, rounds, work_seconds, rest_seconds, youtube_url)
  on table public.workout_sessions to authenticated;
grant update (ended_at, duration_seconds, rpe, notes, youtube_url, rounds, work_seconds, rest_seconds)
  on table public.workout_sessions to authenticated;

grant select, delete on table public.session_exercises to authenticated;
grant insert (session_id, exercise_id, position, note, target_sets, target_reps)
  on table public.session_exercises to authenticated;
grant update (exercise_id, position, note, target_sets, target_reps)
  on table public.session_exercises to authenticated;

grant select, delete on table public.sets to authenticated;
grant insert (session_exercise_id, set_number, weight_kg, reps, done)
  on table public.sets to authenticated;
grant update (weight_kg, reps, done) on table public.sets to authenticated;

alter table public.workout_sessions enable row level security;
alter table public.session_exercises enable row level security;
alter table public.sets enable row level security;

create policy "workout_sessions: own rows"
  on public.workout_sessions for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "session_exercises: own rows"
  on public.session_exercises for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "sets: own rows"
  on public.sets for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

-- Migrations roll forward only. To undo while building:
--   drop table public.sets;
--   drop table public.session_exercises;
--   drop table public.workout_sessions;
--   drop function public.sets_validate();
--   drop function public.session_exercises_validate();
--   drop function public.workout_sessions_validate();
--   drop function public.workout_sessions_lock_finished();
