-- Life L5: the weekly review. One row per user and review week, holding the steps
-- already done. Clients only read it; life_review_set_step is the one way to write.

create table public.life_reviews (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Monday of the review week. A review done on Monday counts for the week that just
  -- ended, so the app sends the previous Monday then.
  week_start date not null check (extract(isodow from week_start) = 1),
  steps text[] not null default '{}' check (
    steps <@ array['inbox', 'focus', 'waiting', 'scheduled', 'projects', 'someday', 'brain_dump']
    and cardinality(steps) <= 7
  ),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, week_start),
  check ((completed_at is not null) = (cardinality(steps) = 7))
);

revoke all on table public.life_reviews from anon, authenticated;
grant select on table public.life_reviews to authenticated;

alter table public.life_reviews enable row level security;

create policy "life_reviews: read own" on public.life_reviews for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

-- Marks or unmarks one step of the caller's review, creating the week's row on first
-- use. The row lock makes two open tabs add their steps one after the other. The
-- review is complete (completed_at set) while all 7 steps are marked. Returns whether
-- it is complete.
create or replace function public.life_review_set_step(
  p_week_start date,
  p_step text,
  p_done boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_steps text[];
begin
  if v_user is null or not (select public.is_allowed()) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_done is null or p_step is null or not (p_step = any (array[
    'inbox', 'focus', 'waiting', 'scheduled', 'projects', 'someday', 'brain_dump'
  ])) then
    raise exception 'unknown step' using errcode = 'invalid_parameter_value';
  end if;
  -- The user's review week starts 1 to 7 days before their today (7 on a Monday), and
  -- their today is within a day of the server's date.
  if p_week_start is null
    or extract(isodow from p_week_start) <> 1
    or p_week_start not between current_date - 8 and current_date then
    raise exception 'not this review week' using errcode = 'invalid_parameter_value';
  end if;

  insert into public.life_reviews (user_id, week_start)
  values (v_user, p_week_start)
  on conflict (user_id, week_start) do nothing;

  select r.steps into v_steps
  from public.life_reviews r
  where r.user_id = v_user and r.week_start = p_week_start
  for update;

  v_steps := array_remove(v_steps, p_step);
  if p_done then
    v_steps := v_steps || p_step;
  end if;

  update public.life_reviews r
  set steps = v_steps,
      completed_at = case when cardinality(v_steps) = 7 then coalesce(r.completed_at, now()) end
  where r.user_id = v_user and r.week_start = p_week_start;

  return cardinality(v_steps) = 7;
end;
$$;

revoke execute on function public.life_review_set_step(date, text, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.life_review_set_step(date, text, boolean) to authenticated;

-- Migrations roll forward only. To undo while building:
--   drop function public.life_review_set_step(date, text, boolean);
--   drop table public.life_reviews;
