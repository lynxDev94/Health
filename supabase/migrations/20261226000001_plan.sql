-- Plan: a fourth space (calendar items for the day, the month and repeats), per-user
-- spaces (which are on, where the app opens) and two more accent colours.

-- 1. Spaces per person, on the profile. Existing users keep what they have: Health, Life
--    and Money on, Plan off, and the app reopens in the space used last ('last').
alter table public.profiles
  add column enabled_spaces text[] not null default '{health,life,money}'
    check (
      array_ndims(enabled_spaces) = 1
      and cardinality(enabled_spaces) between 1 and 4
      and enabled_spaces <@ array['health', 'life', 'money', 'plan']::text[]
    ),
  add column start_space text not null default 'last'
    check (start_space in ('last', 'health', 'life', 'money', 'plan'));

-- The start space must be one that is on (separate, so it can see both columns).
alter table public.profiles
  add constraint profiles_start_space_enabled
  check (start_space = 'last' or start_space = any (enabled_spaces));

grant update (enabled_spaces, start_space) on table public.profiles to authenticated;

-- Pink (Plan's colour in the designs) and purple join the accent presets.
alter table public.profiles drop constraint profiles_theme_check;
alter table public.profiles
  add constraint profiles_theme_check
  check (theme in ('ember', 'volt', 'gold', 'ice', 'pink', 'purple'));

-- 2. Plan items. Times are local wall-clock times (no time zone conversion): an item at
--    10:00 stays at 10:00. A repeating item is one row; its days are worked out in code
--    (lib/rules/plan) for the range on screen, never stored as rows.
create table public.plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- one line, no leading or trailing white space (tabs and line breaks included)
  title text not null check (
    title ~ '^\S(.*\S)?$' and title !~ '[\r\n]' and char_length(title) between 1 and 80
  ),
  note text check (char_length(note) <= 500),
  color text not null check (color in (
    '#FF5FA2', '#FF5C5C', '#FF9F43', '#FFD23F', '#5BE08A', '#4FD1C5', '#7CC4FF', '#B28CFF'
  )),
  -- the day of a one-off item; the first day of a repeating one
  date date not null check (date between '2000-01-01' and '2100-12-31'),
  all_day boolean not null default false,
  start_time time,
  end_time time,
  repeat_kind text not null default 'none'
    check (repeat_kind in ('none', 'daily', 'weekly', 'monthly')),
  -- weekly only: ISO weekdays, 1 = Monday … 7 = Sunday
  repeat_weekdays smallint[],
  -- monthly repeats on date's day of the month (the 31st = the month's last day)
  repeat_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- soft delete, so Delete can be undone
  deleted_at timestamptz,
  unique (id, user_id),
  constraint plan_items_times check (
    (all_day and start_time is null and end_time is null)
    or (not all_day and start_time is not null and end_time is not null
        and end_time > start_time)
  ),
  -- coalesce: a null array would make the check null, and a null check passes
  constraint plan_items_weekdays check (
    coalesce(
      (repeat_kind = 'weekly'
        and array_ndims(repeat_weekdays) = 1
        and cardinality(repeat_weekdays) between 1 and 7
        and repeat_weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
      false)
    or (repeat_kind <> 'weekly' and repeat_weekdays is null)
  ),
  constraint plan_items_until check (
    repeat_until is null or (repeat_kind <> 'none' and repeat_until >= date)
  )
);

create index plan_items_user_date_idx on public.plan_items (user_id, date)
  where deleted_at is null;

create trigger plan_items_updated_at
  before update on public.plan_items
  for each row execute function public.set_updated_at();

revoke all on table public.plan_items from anon, authenticated;
-- No delete: Delete sets deleted_at (Undo clears it).
grant select on table public.plan_items to authenticated;
grant insert (title, note, color, date, all_day, start_time, end_time, repeat_kind,
              repeat_weekdays, repeat_until)
  on table public.plan_items to authenticated;
grant update (title, note, color, date, all_day, start_time, end_time, repeat_kind,
              repeat_weekdays, repeat_until, deleted_at)
  on table public.plan_items to authenticated;

alter table public.plan_items enable row level security;

create policy "plan_items: read own" on public.plan_items for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "plan_items: insert own" on public.plan_items for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "plan_items: update own" on public.plan_items for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

-- 3. One day of an item: done, or skipped (that day deleted, or replaced by a one-off
--    copy). The owner is part of the key, so a day can't point at someone else's item.
create table public.plan_occurrences (
  item_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null check (day between '2000-01-01' and '2100-12-31'),
  state text not null check (state in ('done', 'skipped')),
  created_at timestamptz not null default now(),
  -- The owner is in the key, so a mark on someone else's item never meets their row
  -- (it fails the foreign key instead of revealing that their mark exists).
  primary key (item_id, user_id, day),
  foreign key (item_id, user_id) references public.plan_items (id, user_id) on delete cascade
);

create index plan_occurrences_user_day_idx on public.plan_occurrences (user_id, day);

revoke all on table public.plan_occurrences from anon, authenticated;
grant select, delete on table public.plan_occurrences to authenticated;
grant insert (item_id, day, state) on table public.plan_occurrences to authenticated;
grant update (state) on table public.plan_occurrences to authenticated;

alter table public.plan_occurrences enable row level security;

create policy "plan_occurrences: read own" on public.plan_occurrences for select
  to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "plan_occurrences: insert own" on public.plan_occurrences for insert
  to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "plan_occurrences: update own" on public.plan_occurrences for update
  to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "plan_occurrences: delete own" on public.plan_occurrences for delete
  to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

-- 4. "Only this day" edit of a repeating item, in one transaction: that day is skipped and
--    a one-off copy with the changes takes its place (done if the day was). Security
--    invoker, so RLS decides which items the caller can touch. Returns the copy's id, or
--    null when the item isn't the caller's live repeating item, the day isn't one of its
--    days, or the day was already replaced or deleted (a second tab, a retry).
create function public.plan_edit_one_day(
  p_item_id uuid,
  p_day date,
  p_title text,
  p_color text,
  p_date date,
  p_all_day boolean,
  p_note text default null,
  p_start_time time default null,
  p_end_time time default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item public.plan_items;
  v_state text;
  v_copy uuid;
  v_month_day int;
begin
  select * into v_item from public.plan_items
  where id = p_item_id and deleted_at is null and repeat_kind <> 'none'
  for update;
  if not found
     or p_day < v_item.date
     or (v_item.repeat_until is not null and p_day > v_item.repeat_until) then
    return null;
  end if;

  -- One of the item's days (lib/rules/plan/occurrences.ts): weekly on its weekdays,
  -- monthly on its day of the month (the 31st = a shorter month's last day).
  if v_item.repeat_kind = 'weekly'
     and not (extract(isodow from p_day)::smallint = any (v_item.repeat_weekdays)) then
    return null;
  end if;
  if v_item.repeat_kind = 'monthly' then
    v_month_day := least(
      extract(day from v_item.date)::int,
      extract(day from (date_trunc('month', p_day) + interval '1 month - 1 day'))::int
    );
    if extract(day from p_day)::int <> v_month_day then
      return null;
    end if;
  end if;

  select state into v_state from public.plan_occurrences
  where item_id = p_item_id and day = p_day
  for update;
  if v_state = 'skipped' then
    return null;
  end if;

  if v_state = 'done' then
    update public.plan_occurrences set state = 'skipped'
    where item_id = p_item_id and day = p_day;
  else
    insert into public.plan_occurrences (item_id, day, state)
    values (p_item_id, p_day, 'skipped');
  end if;

  insert into public.plan_items (title, note, color, date, all_day, start_time, end_time)
  values (p_title, p_note, p_color, p_date, p_all_day, p_start_time, p_end_time)
  returning id into v_copy;

  if v_state = 'done' then
    insert into public.plan_occurrences (item_id, day, state) values (v_copy, p_date, 'done');
  end if;
  return v_copy;
end;
$$;

revoke all on function public.plan_edit_one_day(uuid, date, text, text, date, boolean, text, time, time)
  from public, anon;
grant execute on function public.plan_edit_one_day(uuid, date, text, text, date, boolean, text, time, time)
  to authenticated;

-- Migrations roll forward only. To undo while building:
--   drop function public.plan_edit_one_day(uuid, date, text, text, date, boolean, text, time, time);
--   drop table public.plan_occurrences;
--   drop table public.plan_items;
--   alter table public.profiles drop constraint profiles_start_space_enabled,
--     drop column enabled_spaces, drop column start_space;
--   alter table public.profiles drop constraint profiles_theme_check,
--     add constraint profiles_theme_check check (theme in ('ember', 'volt', 'gold', 'ice'));
