-- Habits and daily habit logs.
--
-- Sharing-ready: habits.user_id is the OWNER, and every log records WHO logged it
-- (habit_logs.user_id), unique per (habit, user, day). Partner sharing later adds a
-- habit_members table and widens the read policies; these tables don't change.

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  type text not null check (type in ('do', 'avoid', 'amount')),
  -- amount habits only: daily goal, optional unit, and what the "+" button adds
  target numeric check (target > 0 and target <= 1000000),
  unit text check (char_length(btrim(unit)) between 1 and 16),
  step numeric check (step > 0 and step <= 1000000),
  frequency text not null default 'daily'
    check (frequency in ('daily', 'per_week', 'set_days')),
  per_week_target smallint check (per_week_target between 1 and 6),
  -- ISO weekdays, 1 = Monday … 7 = Sunday
  days smallint[] check (
    cardinality(days) between 1 and 7
    and days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
  ),
  challenge_days smallint check (challenge_days between 1 and 365),
  -- the user's local date when the habit was created
  start_date date not null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),

  constraint habits_amount_fields check (
    (type = 'amount') = (target is not null and step is not null)
    and (unit is null or type = 'amount')
  ),
  constraint habits_frequency_fields check (
    (frequency = 'per_week') = (per_week_target is not null)
    and (frequency = 'set_days') = (days is not null)
  ),
  -- "Avoid" is a run of clean days, so it is always daily.
  constraint habits_avoid_is_daily check (type <> 'avoid' or frequency = 'daily')
);

create index habits_user_active_idx on public.habits (user_id) where archived_at is null;

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- the user's local calendar day (profiles.timezone), never a UTC date
  date date not null,
  value numeric check (value >= 0 and value <= 10000000),
  slip boolean not null default false,
  created_at timestamptz not null default now(),
  unique (habit_id, user_id, date)
);

create index habit_logs_user_date_idx on public.habit_logs (user_id, date);
-- Latest slip per habit (avoid streaks), however old.
create index habit_logs_slips_idx on public.habit_logs (habit_id, date desc) where slip;

-- A log must match its habit: "do" = presence only, "amount" = value, "avoid" = slip.
-- Runs as the caller (security invoker), so it can only see habits RLS allows.
create or replace function public.habit_logs_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  h record;
begin
  select type, user_id, archived_at, start_date into h from public.habits where id = new.habit_id;
  if not found then
    raise exception 'habit not found' using errcode = '23503';
  end if;
  if h.user_id <> new.user_id then
    raise exception 'cannot log another user''s habit' using errcode = '42501';
  end if;
  if h.archived_at is not null then
    raise exception 'habit is archived' using errcode = '23514';
  end if;
  -- Local "today" can be one day ahead of the server's UTC date, never more.
  if new.date < h.start_date or new.date > current_date + 1 then
    raise exception 'log date outside the habit''s range' using errcode = '23514';
  end if;
  if (h.type = 'do' and (new.value is not null or new.slip))
     or (h.type = 'amount' and (new.value is null or new.slip))
     or (h.type = 'avoid' and (new.value is not null or not new.slip)) then
    raise exception 'log does not match habit type %', h.type using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger habit_logs_validate
  before insert or update on public.habit_logs
  for each row execute function public.habit_logs_validate();

revoke execute on function public.habit_logs_validate() from public, anon, authenticated;

-- Grants: explicit and minimal (default privileges are revoked project-wide).
revoke all on table public.habits, public.habit_logs from anon, authenticated;

-- Column-level insert: id, user_id (default auth.uid()), archived_at and created_at are
-- set by the database, never by the client.
grant select on table public.habits to authenticated;
grant insert (name, type, target, unit, step, frequency, per_week_target, days, challenge_days, start_date)
  on table public.habits to authenticated;
-- type and start_date are fixed after creation (existing logs depend on them).
grant update (name, target, unit, step, frequency, per_week_target, days, challenge_days, archived_at)
  on table public.habits to authenticated;
-- No delete: habits are archived, so their history stays.

grant select, delete on table public.habit_logs to authenticated;
grant insert (habit_id, date, value, slip) on table public.habit_logs to authenticated;
grant update (value, slip) on table public.habit_logs to authenticated;

alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;

create policy "habits: read own"
  on public.habits for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "habits: insert own"
  on public.habits for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "habits: update own"
  on public.habits for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "habit_logs: read own"
  on public.habit_logs for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "habit_logs: insert own on own habit"
  on public.habit_logs for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.is_allowed())
    and exists (
      select 1 from public.habits h
      where h.id = habit_id and h.user_id = (select auth.uid())
    )
  );

create policy "habit_logs: update own"
  on public.habit_logs for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "habit_logs: delete own"
  on public.habit_logs for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

-- Atomic "+ step" for amount habits: two quick taps add up instead of overwriting.
-- Adds the habit's own step (callers can't pass an arbitrary amount).
-- security invoker: RLS and the validation trigger apply as for any insert/update,
-- so it only works on the caller's own, active amount habits. Returns null otherwise.
create or replace function public.add_habit_amount(p_habit_id uuid, p_date date)
returns numeric
language sql
security invoker
set search_path = ''
as $$
  insert into public.habit_logs (habit_id, date, value)
  select h.id, p_date, h.step
  from public.habits h
  where h.id = p_habit_id and h.type = 'amount'
  on conflict (habit_id, user_id, date)
  do update set value = least(public.habit_logs.value + excluded.value, 10000000)
  returning value;
$$;

revoke execute on function public.add_habit_amount(uuid, date) from public, anon;
grant execute on function public.add_habit_amount(uuid, date) to authenticated;

-- Latest slip on or before p_today for each of the caller's habits. Avoid streaks need only
-- this and the start date, so they never depend on how much log history the app loads.
-- security invoker: RLS limits it to the caller's own rows.
create or replace function public.latest_habit_slips(p_today date)
returns table (habit_id uuid, date date)
language sql
stable
security invoker
set search_path = ''
as $$
  select distinct on (l.habit_id) l.habit_id, l.date
  from public.habit_logs l
  where l.slip and l.date <= p_today
  order by l.habit_id, l.date desc;
$$;

revoke execute on function public.latest_habit_slips(date) from public, anon;
grant execute on function public.latest_habit_slips(date) to authenticated;

-- Migrations roll forward only. To undo while building:
--   drop function public.latest_habit_slips(date);
--   drop function public.add_habit_amount(uuid, date);
--   drop table public.habit_logs;
--   drop function public.habit_logs_validate();
--   drop table public.habits;
