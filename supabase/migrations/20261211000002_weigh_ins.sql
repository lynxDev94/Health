-- Weekly weigh-ins (one row per local day) and the answered 4-week target check-ins.

create table public.weigh_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- the user's local calendar day (profiles.timezone)
  date date not null,
  weight_kg numeric(5, 1) not null check (weight_kg between 30 and 300),
  waist_cm numeric(5, 1) check (waist_cm between 40 and 200),
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

create table public.target_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('stall', 'too_fast')),
  delta_kcal smallint not null check (delta_kcal between -200 and 200),
  answer text not null check (answer in ('accepted', 'declined')),
  created_at timestamptz not null default now()
);

-- One answer per day: a double tap or retry fails instead of applying the change twice.
create unique index target_checkins_user_date_idx on public.target_checkins (user_id, date desc);

-- Local "today" can be one day ahead of the server's UTC date, never more.
create or replace function public.weigh_ins_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.date > current_date + 1 or new.date < date '2000-01-01' then
    raise exception 'weigh-in date out of range' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger weigh_ins_validate
  before insert or update on public.weigh_ins
  for each row execute function public.weigh_ins_validate();

revoke execute on function public.weigh_ins_validate() from public, anon, authenticated;

-- Records the answer and, when accepted, moves the calorie adjustment (one transaction).
-- The TypeScript rule decides the delta; the profile's check constraint bounds the total.
-- security invoker: RLS limits it to the caller's own rows.
create or replace function public.answer_target_checkin(
  p_date date,
  p_kind text,
  p_delta smallint,
  p_accepted boolean
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.target_checkins (date, kind, delta_kcal, answer)
  values (p_date, p_kind, p_delta, case when p_accepted then 'accepted' else 'declined' end);
  if p_accepted then
    update public.profiles
    set calorie_adjustment_kcal = calorie_adjustment_kcal + p_delta
    where user_id = (select auth.uid());
    if not found then
      raise exception 'profile not found' using errcode = 'P0002';
    end if;
  end if;
end;
$$;

revoke execute on function public.answer_target_checkin(date, text, smallint, boolean) from public, anon;
grant execute on function public.answer_target_checkin(date, text, smallint, boolean) to authenticated;

revoke all on table public.weigh_ins, public.target_checkins from anon, authenticated;

grant select, delete on table public.weigh_ins to authenticated;
grant insert (date, weight_kg, waist_cm) on table public.weigh_ins to authenticated;
-- date is included because an upsert on (user_id, date) sets every column it sends.
grant update (date, weight_kg, waist_cm) on table public.weigh_ins to authenticated;

-- Check-ins are a record: written once through answer_target_checkin, never changed.
grant select on table public.target_checkins to authenticated;
grant insert (date, kind, delta_kcal, answer) on table public.target_checkins to authenticated;

alter table public.weigh_ins enable row level security;
alter table public.target_checkins enable row level security;

create policy "weigh_ins: own rows"
  on public.weigh_ins for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "target_checkins: own rows"
  on public.target_checkins for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

-- Migrations roll forward only. To undo while building:
--   drop function public.answer_target_checkin(date, text, smallint, boolean);
--   drop table public.target_checkins, public.weigh_ins;
--   drop function public.weigh_ins_validate();
