-- Money batch 3: salary soft delete, goals (with the payday split), net worth, and the
-- coach's opt-in money summary.
--
-- Periods are soft-deleted now, so Undo restores the same id: goal entries from a
-- payday point at their period. Deleted periods are purged lazily (older than a day)
-- by the functions that start and delete salaries; no scheduled job.

-- ---------- Periods: soft delete ----------

alter table public.money_periods add column deleted_at timestamptz;

-- One live period per day (a deleted one can be restored only while its day is free).
alter table public.money_periods drop constraint money_periods_user_id_start_date_key;
create unique index money_periods_user_day_idx
  on public.money_periods (user_id, start_date) where deleted_at is null;
-- The lazy purge finds a user's deleted periods.
create index money_periods_deleted_idx
  on public.money_periods (user_id, deleted_at) where deleted_at is not null;

-- Clients see live periods only, so every read (and the security-invoker totals) skips
-- deleted ones without a filter of its own.
drop policy "money_periods: read own" on public.money_periods;
create policy "money_periods: read own" on public.money_periods for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()) and deleted_at is null);
-- Edits and deletes go through the functions below (a payday's split moves with them).
revoke update, delete on table public.money_periods from authenticated;
drop policy "money_periods: update own" on public.money_periods;
drop policy "money_periods: delete own" on public.money_periods;

-- Editing a salary, with its split: the neighbours are live periods only.
drop function public.money_update_period(uuid, date, integer, integer);
create function public.money_update_period(
  p_period_id uuid,
  p_start_date date,
  p_salary_cents integer,
  p_savings_cents integer,
  p_goal_ids uuid[],
  p_amounts integer[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_old_start date;
  v_previous date;
  v_next date;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_start_date is null or p_start_date > current_date + 1
     or p_start_date < date '2000-01-01' then
    raise exception 'start date required, not in the future'
      using errcode = 'invalid_parameter_value';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('money_periods:' || v_user_id::text, 0));
  select start_date into v_old_start from public.money_periods
  where id = p_period_id and user_id = v_user_id and deleted_at is null;
  if not found then
    raise exception 'period not found' using errcode = 'no_data_found';
  end if;
  select max(start_date) into v_previous from public.money_periods
  where user_id = v_user_id and start_date < v_old_start and deleted_at is null;
  select min(start_date) into v_next from public.money_periods
  where user_id = v_user_id and start_date > v_old_start and deleted_at is null;
  if (v_previous is not null and p_start_date <= v_previous)
     or (v_next is not null and p_start_date >= v_next) then
    raise exception 'start date outside its neighbours' using errcode = 'MP001';
  end if;
  update public.money_periods
  set start_date = p_start_date,
      salary_cents = p_salary_cents,
      savings_cents = p_savings_cents
  where id = p_period_id and user_id = v_user_id;
  perform public.money_set_period_split(p_period_id, p_goal_ids, p_amounts);
end;
$$;

-- ---------- Goals ----------

create table public.money_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (
    name = btrim(name) and char_length(name) between 1 and 40 and name !~ '[[:cntrl:]]'
  ),
  target_cents integer not null check (target_cents between 100 and 100000000),
  -- "By Sep 2027": the first day of that month; null = no date
  target_month date check (target_month = date_trunc('month', target_month)::date),
  color text not null check (color in (
    '#C6F25B', '#FF7A2E', '#7CC4FF', '#FFD23F', '#E05BD6', '#4FD1C5', '#B28CFF', '#A3A6AB'
  )),
  -- suggested a share of the savings in "Salary arrived"
  on_payday boolean not null default true,
  sort_order integer not null default 0,
  -- the user's day it was made (the start of its "on track" line)
  created_on date not null default current_date,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index money_goals_user_idx on public.money_goals (user_id, sort_order)
  where deleted_at is null;

create trigger money_goals_updated_at
  before update on public.money_goals
  for each row execute function public.set_updated_at();

-- What was put aside (or taken out, negative) for a goal: by hand ("Add money"), as
-- "already saved" when the goal was made, or from a payday (period_id).
create table public.money_goal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  amount_cents integer not null check (
    amount_cents <> 0 and amount_cents between -100000000 and 100000000
  ),
  occurred_on date not null,
  period_id uuid,
  -- set with its period's soft delete (and cleared by its Undo)
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.money_goals (id, user_id),
  foreign key (period_id, user_id)
    references public.money_periods (id, user_id) on delete cascade
);

create index money_goal_entries_goal_idx on public.money_goal_entries (goal_id, occurred_on)
  where deleted_at is null;
create index money_goal_entries_user_idx
  on public.money_goal_entries (user_id, occurred_on, created_at) where deleted_at is null;
create index money_goal_entries_period_idx on public.money_goal_entries (period_id)
  where period_id is not null;

revoke all on table public.money_goals, public.money_goal_entries from anon, authenticated;
grant select on table public.money_goals to authenticated;
-- Created by money_create_goal (with its "already saved"); edited and soft-deleted here.
grant update (name, target_cents, target_month, color, on_payday, sort_order, deleted_at)
  on table public.money_goals to authenticated;
-- "Add money" and its Undo (a delete); payday entries only through the salary functions.
grant select, delete on table public.money_goal_entries to authenticated;
grant insert (goal_id, amount_cents, occurred_on) on table public.money_goal_entries
  to authenticated;

alter table public.money_goals enable row level security;
alter table public.money_goal_entries enable row level security;

create policy "money_goals: read own" on public.money_goals for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_goals: update own" on public.money_goals for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

-- Entries of a deleted period stay hidden with it (they come back on Undo).
create policy "money_goal_entries: read own" on public.money_goal_entries
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()) and deleted_at is null);
create policy "money_goal_entries: insert own" on public.money_goal_entries
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
-- A payday's entries change with its salary (money_set_period_split), not one by one.
create policy "money_goal_entries: delete own" on public.money_goal_entries
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()) and period_id is null);

-- Money goes only into a live goal of the owner (the foreign key checks the owner).
create function public.money_goal_entries_live_goal()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.money_goals
    where id = new.goal_id and user_id = new.user_id and deleted_at is null
  ) then
    raise exception 'goal not found' using errcode = 'no_data_found';
  end if;
  return new;
end;
$$;

create trigger money_goal_entries_live_goal
  before insert on public.money_goal_entries
  for each row execute function public.money_goal_entries_live_goal();

-- Undo of a deleted goal keeps the 20-goal cap (money_create_goal checks new ones).
create function public.money_goals_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('money_goals:' || new.user_id::text, 0));
  if (select count(*) from public.money_goals
      where user_id = new.user_id and deleted_at is null) >= 20 then
    raise exception 'up to 20 goals' using errcode = 'MG001';
  end if;
  return new;
end;
$$;

create trigger money_goals_limit
  before update of deleted_at on public.money_goals
  for each row when (old.deleted_at is not null and new.deleted_at is null)
  execute function public.money_goals_limit();

-- New goal (24d), with what is already put aside for it. Up to 20 live goals.
create function public.money_create_goal(
  p_name text,
  p_target_cents integer,
  p_target_month date,
  p_color text,
  p_on_payday boolean,
  p_already_saved_cents integer,
  p_today date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_goal_id uuid;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_today is null or p_today < current_date - 1 or p_today > current_date + 1 then
    raise exception 'today out of range' using errcode = 'invalid_parameter_value';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('money_goals:' || v_user_id::text, 0));
  if (select count(*) from public.money_goals
      where user_id = v_user_id and deleted_at is null) >= 20 then
    raise exception 'up to 20 goals' using errcode = 'MG001';
  end if;
  insert into public.money_goals (
    user_id, name, target_cents, target_month, color, on_payday, sort_order, created_on
  ) values (
    v_user_id, btrim(p_name), p_target_cents, p_target_month, p_color, p_on_payday,
    coalesce((select max(sort_order) + 1 from public.money_goals
              where user_id = v_user_id and deleted_at is null), 0),
    p_today
  ) returning id into v_goal_id;
  if coalesce(p_already_saved_cents, 0) > 0 then
    insert into public.money_goal_entries (user_id, goal_id, amount_cents, occurred_on)
    values (v_user_id, v_goal_id, p_already_saved_cents, p_today);
  end if;
  return v_goal_id;
end;
$$;

-- ---------- Salary: start, split, delete, restore ----------

-- Deleted periods older than a day go for good (their goal entries with them).
create function public.money_purge_periods(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.money_periods
  where user_id = p_user_id and deleted_at < now() - interval '1 day';
$$;

-- A payday's goal entries: replaces the period's split. Goals must be the owner's live
-- ones, each once; the amounts fit in the period's savings.
create function public.money_set_period_split(
  p_period_id uuid,
  p_goal_ids uuid[],
  p_amounts integer[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_period public.money_periods%rowtype;
  v_count integer := coalesce(cardinality(p_goal_ids), 0);
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  select * into v_period from public.money_periods
  where id = p_period_id and user_id = v_user_id and deleted_at is null
  for update;
  if not found then
    raise exception 'period not found' using errcode = 'no_data_found';
  end if;
  if v_count <> coalesce(cardinality(p_amounts), 0) or v_count > 20
    or (select count(distinct g) from unnest(p_goal_ids) g) <> v_count
    or exists (select 1 from unnest(p_amounts) a where a is null or a <= 0) then
    raise exception 'bad split' using errcode = 'invalid_parameter_value';
  end if;
  if (select coalesce(sum(a), 0) from unnest(p_amounts) a) > v_period.savings_cents then
    raise exception 'split above the savings' using errcode = 'MG002';
  end if;
  if (select count(*) from public.money_goals
      where id = any(p_goal_ids) and user_id = v_user_id and deleted_at is null)
     <> v_count then
    raise exception 'goal not found' using errcode = 'no_data_found';
  end if;
  -- A deleted goal's share stays (its Undo brings the goal back whole); the form only
  -- lists live goals.
  delete from public.money_goal_entries e
  where e.period_id = p_period_id and e.user_id = v_user_id
    and exists (
      select 1 from public.money_goals g
      where g.id = e.goal_id and g.deleted_at is null
    );
  insert into public.money_goal_entries (
    user_id, goal_id, amount_cents, occurred_on, period_id
  )
  select v_user_id, g.goal_id, g.amount, v_period.start_date, p_period_id
  from unnest(p_goal_ids, p_amounts) as g (goal_id, amount);
end;
$$;

-- Salary arrived (23b): a new period after the latest one, with its split.
create function public.money_start_period(
  p_start_date date,
  p_salary_cents integer,
  p_savings_cents integer,
  p_goal_ids uuid[],
  p_amounts integer[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_period_id uuid;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_start_date is null or p_start_date > current_date + 1
     or p_start_date < date '2000-01-01' then
    raise exception 'start date required, not in the future'
      using errcode = 'invalid_parameter_value';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('money_periods:' || v_user_id::text, 0));
  perform public.money_purge_periods(v_user_id);
  if exists (
    select 1 from public.money_periods
    where user_id = v_user_id and deleted_at is null and start_date > p_start_date
  ) then
    raise exception 'start date before the current period' using errcode = 'MP001';
  end if;
  insert into public.money_periods (user_id, start_date, salary_cents, savings_cents)
  values (v_user_id, p_start_date, p_salary_cents, p_savings_cents)
  returning id into v_period_id;
  perform public.money_set_period_split(v_period_id, p_goal_ids, p_amounts);
  return v_period_id;
end;
$$;

-- Delete a salary (soft, with its goal entries), so Undo brings back the same id.
create function public.money_delete_period(p_period_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := now();
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('money_periods:' || v_user_id::text, 0));
  perform public.money_purge_periods(v_user_id);
  update public.money_periods set deleted_at = v_now
  where id = p_period_id and user_id = v_user_id and deleted_at is null;
  if not found then
    raise exception 'period not found' using errcode = 'no_data_found';
  end if;
  update public.money_goal_entries set deleted_at = v_now
  where period_id = p_period_id and user_id = v_user_id and deleted_at is null;
end;
$$;

-- Undo of a deleted salary: the same period and goal entries, while its day is free.
create function public.money_restore_period(p_period_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_deleted timestamptz;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('money_periods:' || v_user_id::text, 0));
  select deleted_at into v_deleted from public.money_periods
  where id = p_period_id and user_id = v_user_id and deleted_at is not null
  for update;
  if not found then
    raise exception 'nothing to restore' using errcode = 'no_data_found';
  end if;
  -- A period starting that day now: unique_violation (the app says so).
  update public.money_periods set deleted_at = null where id = p_period_id;
  update public.money_goal_entries set deleted_at = null
  where period_id = p_period_id and user_id = v_user_id and deleted_at = v_deleted;
end;
$$;

-- ---------- Net worth ----------

create table public.money_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (
    name = btrim(name) and char_length(name) between 1 and 40 and name !~ '[[:cntrl:]]'
  ),
  sort_order integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index money_accounts_user_idx on public.money_accounts (user_id, sort_order)
  where deleted_at is null;

create trigger money_accounts_updated_at
  before update on public.money_accounts
  for each row execute function public.set_updated_at();

-- A balance on a day (one per account and day; a second update that day replaces it).
-- Negative for a card or a loan.
create table public.money_account_balances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  balance_cents bigint not null check (balance_cents between -10000000000 and 10000000000),
  as_of date not null,
  created_at timestamptz not null default now(),
  unique (account_id, as_of),
  foreign key (account_id, user_id)
    references public.money_accounts (id, user_id) on delete cascade
);

create index money_account_balances_user_idx
  on public.money_account_balances (user_id, as_of desc);

revoke all on table public.money_accounts, public.money_account_balances
  from anon, authenticated;
grant select on table public.money_accounts to authenticated;
grant insert (name, sort_order) on table public.money_accounts to authenticated;
grant update (name, sort_order, deleted_at) on table public.money_accounts to authenticated;
grant select, delete on table public.money_account_balances to authenticated;
grant insert (account_id, balance_cents, as_of) on table public.money_account_balances
  to authenticated;
grant update (balance_cents) on table public.money_account_balances to authenticated;

alter table public.money_accounts enable row level security;
alter table public.money_account_balances enable row level security;

create policy "money_accounts: read own" on public.money_accounts for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_accounts: insert own" on public.money_accounts for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_accounts: update own" on public.money_accounts for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "money_account_balances: read own" on public.money_account_balances
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_account_balances: insert own" on public.money_account_balances
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_account_balances: update own" on public.money_account_balances
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_account_balances: delete own" on public.money_account_balances
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

-- Up to 20 live accounts per user, and balances only for live ones (and up to 1000 rows
-- per account).
create function public.money_accounts_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('money_accounts:' || new.user_id::text, 0));
  if (select count(*) from public.money_accounts
      where user_id = new.user_id and deleted_at is null) >= 20 then
    raise exception 'up to 20 accounts' using errcode = 'MA001';
  end if;
  return new;
end;
$$;

create trigger money_accounts_limit
  before insert on public.money_accounts
  for each row execute function public.money_accounts_limit();
create trigger money_accounts_limit_restore
  before update of deleted_at on public.money_accounts
  for each row when (old.deleted_at is not null and new.deleted_at is null)
  execute function public.money_accounts_limit();

create function public.money_account_balances_live()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.money_accounts
    where id = new.account_id and user_id = new.user_id and deleted_at is null
  ) then
    raise exception 'account not found' using errcode = 'no_data_found';
  end if;
  if (select count(*) from public.money_account_balances
      where account_id = new.account_id) >= 1000 then
    raise exception 'too many balances' using errcode = 'MA001';
  end if;
  return new;
end;
$$;

create trigger money_account_balances_live
  before insert on public.money_account_balances
  for each row execute function public.money_account_balances_live();

-- ---------- Coach (opt-in; used by the weekly review from Phase 4) ----------

alter table public.money_settings
  add column coach_access boolean not null default false;
grant update (coach_access) on table public.money_settings to authenticated;

-- What the coach may see when the user turned it on: per category the spending of the
-- current and the 3 periods before it and its limit, and each goal's progress. No notes,
-- shops, single expenses, salaries or balances. Null when it's off. Security invoker:
-- the caller's own rows only.
create function public.money_coach_summary()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_periods date[];
  v_spend jsonb;
begin
  if v_user_id is null or not coalesce((
    select coach_access from public.money_settings where user_id = v_user_id
  ), false) then
    return null;
  end if;
  -- deleted_at filters too, so it holds without RLS (a backend role) as well.
  select coalesce(array_agg(start_date order by start_date), '{}') into v_periods
  from (
    select start_date from public.money_periods
    where user_id = v_user_id and deleted_at is null
    order by start_date desc
    limit 4
  ) recent;
  -- The spending once, by category: { category_id: { period_start: cents } }.
  if cardinality(v_periods) > 0 then
    select coalesce(jsonb_object_agg(category_id, spent), '{}'::jsonb) into v_spend
    from (
      select s.category_id, jsonb_object_agg(s.period_start, s.spent_cents) as spent
      from public.money_period_spend(v_periods[1]) s
      where s.period_start = any(v_periods)
      group by s.category_id
    ) by_category;
  end if;
  -- Category and goal names are user text: the coach treats them as data.
  return jsonb_build_object(
    'periods', to_jsonb(v_periods),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', c.name,
        'limit_cents', c.limit_cents,
        'spent', coalesce(v_spend -> c.id::text, '{}'::jsonb)
      ) order by c.sort_order)
      from public.money_categories c
      where c.user_id = v_user_id and c.deleted_at is null and cardinality(v_periods) > 0
    ), '[]'::jsonb),
    'goals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', g.name,
        'target_cents', g.target_cents,
        'target_month', g.target_month,
        'saved_cents', coalesce((
          select sum(e.amount_cents) from public.money_goal_entries e
          where e.goal_id = g.id and e.deleted_at is null
        ), 0)
      ) order by g.sort_order)
      from public.money_goals g
      where g.user_id = v_user_id and g.deleted_at is null
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------- Grants ----------

revoke execute on function public.money_goal_entries_live_goal()
  from public, anon, authenticated, service_role;
revoke execute on function public.money_accounts_limit()
  from public, anon, authenticated, service_role;
revoke execute on function public.money_goals_limit()
  from public, anon, authenticated, service_role;
revoke execute on function public.money_account_balances_live()
  from public, anon, authenticated, service_role;
revoke execute on function public.money_purge_periods(uuid)
  from public, anon, authenticated, service_role;
revoke execute on function public.money_create_goal(text, integer, date, text, boolean, integer, date)
  from public, anon, authenticated, service_role;
grant execute on function public.money_create_goal(text, integer, date, text, boolean, integer, date)
  to authenticated;
revoke execute on function public.money_set_period_split(uuid, uuid[], integer[])
  from public, anon, authenticated, service_role;
grant execute on function public.money_set_period_split(uuid, uuid[], integer[])
  to authenticated;
revoke execute on function public.money_start_period(date, integer, integer, uuid[], integer[])
  from public, anon, authenticated, service_role;
grant execute on function public.money_start_period(date, integer, integer, uuid[], integer[])
  to authenticated;
revoke execute on function public.money_delete_period(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.money_delete_period(uuid) to authenticated;
revoke execute on function public.money_restore_period(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.money_restore_period(uuid) to authenticated;
revoke execute on function public.money_update_period(uuid, date, integer, integer, uuid[], integer[])
  from public, anon, authenticated, service_role;
grant execute on function public.money_update_period(uuid, date, integer, integer, uuid[], integer[])
  to authenticated;
revoke execute on function public.money_coach_summary() from public, anon;
grant execute on function public.money_coach_summary() to authenticated;

-- Migrations roll forward only. To undo while building:
--   drop function public.money_coach_summary();
--   alter table public.money_settings drop column coach_access;
--   drop table public.money_account_balances, public.money_accounts;
--   drop function public.money_account_balances_live(), public.money_accounts_limit();
--   drop function public.money_restore_period(uuid), public.money_delete_period(uuid);
--   drop function public.money_start_period(date, integer, integer, uuid[], integer[]);
--   drop function public.money_set_period_split(uuid, uuid[], integer[]);
--   drop function public.money_purge_periods(uuid);
--   drop function public.money_create_goal(text, integer, date, text, boolean, integer, date);
--   drop table public.money_goal_entries, public.money_goals;
--   drop function public.money_goal_entries_live_goal(), public.money_goals_limit();
--   drop function public.money_update_period(uuid, date, integer, integer, uuid[], integer[]);
--   (restore money_update_period from 20261223000001, the periods grants, policies and the
--   unique (user_id, start_date) constraint, then drop money_periods.deleted_at)
