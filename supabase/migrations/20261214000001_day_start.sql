-- The local hour a new day starts: before it, sessions, meals, check-ins and weigh-ins
-- still count for the previous day (late nights). 0 keeps midnight.

alter table public.profiles
  add column day_start_hour smallint not null default 4
    check (day_start_hour between 0 and 6);

grant update (day_start_hour) on table public.profiles to authenticated;

-- Migrations roll forward only. To undo while building:
--   alter table public.profiles drop column day_start_hour;
