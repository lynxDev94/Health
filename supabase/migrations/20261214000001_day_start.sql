-- The local hour a new day starts: before it, sessions, meals, check-ins and weigh-ins
-- still count for the previous day (late nights). 0 keeps midnight.

alter table public.profiles
  add column day_start_hour smallint not null default 4
    check (day_start_hour between 0 and 6);

grant update (day_start_hour) on table public.profiles to authenticated;

-- Migrations roll forward only. To undo while building:
--   alter table public.profiles drop column day_start_hour;
--   and restore current_date - 31 in food_date_validate, current_date - 7 in
--   workout_sessions_validate (20261211000003_food.sql, 20261209000003_workouts.sql).

-- "Today" can now be a day behind the user's calendar date, and a zone west of UTC puts
-- it another day behind the server's UTC current_date: widen the lower bounds by one day
-- so the app's 30-day food backlog and 7-day missed-session logging still fit.
create or replace function public.food_date_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.date < current_date - 32 or new.date > current_date + 1 then
    raise exception 'date outside the logging window' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.workout_sessions_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.date > current_date + 1 or new.date < current_date - 9 then
    raise exception 'session date out of range' using errcode = '23514';
  end if;
  return new;
end;
$$;
