-- Change the date of a finished session or a logged meal (the last 30 local days).

-- Sessions ------------------------------------------------------------------------------

-- Finished sessions stay locked except for: clearing the routine or plan link (foreign
-- keys' "on delete set null"), and moving the session to another day, which may relink
-- it to that day's plan.
create or replace function public.workout_sessions_lock_finished()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.ended_at is not null then
    if (new.routine_id is null or new.routine_id = old.routine_id)
      and (
        new.planned_session_id is null
        or new.planned_session_id = old.planned_session_id
        or new.date is distinct from old.date
      )
      and to_jsonb(new) - 'routine_id' - 'planned_session_id' - 'date'
        = to_jsonb(old) - 'routine_id' - 'planned_session_id' - 'date' then
      return new;
    end if;
    raise exception 'session is finished' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Moving: finished sessions only, within the back-logging window ("today" can trail the
-- server's UTC date by two days); a moved session can't keep the old day's plan link.
create or replace function public.workout_sessions_move_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.date is distinct from old.date then
    if old.ended_at is null then
      raise exception 'only a finished session can move' using errcode = '42501';
    end if;
    if new.date < current_date - 32 or new.date > current_date + 1 then
      raise exception 'session date out of range' using errcode = '23514';
    end if;
  end if;
  -- A moved session (or a changed link) may only count for the caller's own plan of the
  -- same type, still planned, on the session's day.
  if new.planned_session_id is not null
    and (
      new.planned_session_id is distinct from old.planned_session_id
      or new.date is distinct from old.date
    )
    and not exists (
      select 1 from public.planned_sessions
      where id = new.planned_session_id and user_id = new.user_id and date = new.date
        and type = new.type and status = 'planned'
    ) then
    raise exception 'planned session not found' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger workout_sessions_move_validate
  before update of date, planned_session_id on public.workout_sessions
  for each row execute function public.workout_sessions_move_validate();

revoke execute on function public.workout_sessions_move_validate()
  from public, anon, authenticated;

grant update (date, planned_session_id) on table public.workout_sessions to authenticated;

-- Meals ---------------------------------------------------------------------------------

drop trigger meals_validate on public.meals;
create trigger meals_validate
  before insert or update of date on public.meals
  for each row execute function public.food_date_validate();

grant update (date) on table public.meals to authenticated;

-- Migrations roll forward only. To undo while building:
--   revoke update (date, planned_session_id) on public.workout_sessions from authenticated;
--   revoke update (date) on public.meals from authenticated;
--   drop trigger workout_sessions_move_validate on public.workout_sessions;
--   drop function public.workout_sessions_move_validate();
--   drop trigger meals_validate on public.meals;
--   create trigger meals_validate before insert on public.meals
--     for each row execute function public.food_date_validate();
--   and restore workout_sessions_lock_finished from 20261210000001_planning.sql.
