-- Money space (batch 1): settings, pay periods, spending categories and transactions.
-- Owner-only RLS on every table, like the life_ tables. Money is integer cents (EUR).
--
-- A period runs from its start_date (the day the salary arrived) until the next
-- period's start_date; planned = salary − savings. Totals, "left", the expected payday
-- and suggested limits are computed in lib/rules/money (no stored totals).

create table public.money_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  usual_salary_cents integer not null check (usual_salary_cents between 0 and 100000000),
  usual_savings_cents integer not null check (usual_savings_cents between 0 and 100000000),
  -- the usual (expected) payday, day of month; the 31st means the month's last day
  payday_day smallint not null check (payday_day between 1 and 31),
  -- "Not now" on the Set limits card hides it until this local day
  limits_prompt_hidden_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint money_settings_savings_fit check (usual_savings_cents <= usual_salary_cents)
);

create table public.money_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  start_date date not null,
  salary_cents integer not null check (salary_cents between 1 and 100000000),
  savings_cents integer not null check (savings_cents >= 0),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, start_date),
  constraint money_periods_savings_fit check (savings_cents <= salary_cents)
);

create table public.money_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 30),
  color text not null check (color in (
    '#C6F25B', '#FF7A2E', '#7CC4FF', '#FFD23F', '#E05BD6', '#4FD1C5', '#B28CFF', '#A3A6AB'
  )),
  -- null = no limit
  limit_cents integer check (limit_cents between 1 and 100000000),
  sort_order integer not null default 0,
  -- the catch-all for expenses without a category: one per user, never deleted
  is_other boolean not null default false,
  -- soft delete (its expenses are moved to another category first)
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  constraint money_categories_other_stays check (not (is_other and deleted_at is not null))
);

create unique index money_categories_user_name_idx
  on public.money_categories (user_id, lower(name)) where deleted_at is null;
create unique index money_categories_one_other_idx
  on public.money_categories (user_id) where is_other;
create index money_categories_user_idx
  on public.money_categories (user_id, sort_order) where deleted_at is null;

create table public.money_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('expense', 'income')),
  amount_cents integer not null check (amount_cents between 1 and 100000000),
  category_id uuid,
  note text check (char_length(note) <= 80),
  occurred_on date not null,
  created_at timestamptz not null default now(),
  -- soft delete, so "Delete" can be undone
  deleted_at timestamptz,
  unique (id, user_id),
  -- the owner's own category only
  foreign key (category_id, user_id)
    references public.money_categories (id, user_id),
  -- an expense always has a category (the app picks Other); income has none
  constraint money_transactions_category_kind
    check ((kind = 'expense') = (category_id is not null))
);

-- A period's expenses (Home, History) and the note → category memory.
create index money_transactions_user_day_idx
  on public.money_transactions (user_id, occurred_on desc, created_at desc)
  where deleted_at is null;
create index money_transactions_category_idx
  on public.money_transactions (category_id) where category_id is not null;

create trigger money_settings_updated_at
  before update on public.money_settings
  for each row execute function public.set_updated_at();

-- Not into a deleted category (the FK alone allows the owner's deleted ones).
create function public.money_transactions_category_live()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.category_id is not null
    and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id)
    and exists (
      select 1 from public.money_categories
      where id = new.category_id and deleted_at is not null
    ) then
    raise exception 'category is deleted' using errcode = 'foreign_key_violation';
  end if;
  return new;
end;
$$;
create trigger money_transactions_category_live
  before insert or update of category_id on public.money_transactions
  for each row execute function public.money_transactions_category_live();

-- Grants: explicit and minimal (default privileges are revoked project-wide).
revoke all on table
  public.money_settings, public.money_periods, public.money_categories,
  public.money_transactions
  from anon, authenticated;

-- Created only by money_setup (with the Other category); no insert grant.
grant select, delete on table public.money_settings to authenticated;
grant update (usual_salary_cents, usual_savings_cents, payday_day, limits_prompt_hidden_until)
  on table public.money_settings to authenticated;

grant select, delete on table public.money_periods to authenticated;
grant insert (start_date, salary_cents, savings_cents) on table public.money_periods to authenticated;
grant update (salary_cents, savings_cents) on table public.money_periods to authenticated;

-- No delete and no is_other / deleted_at: categories are created by money_setup (Other)
-- or plainly, and deleted only through money_delete_category (which moves the expenses).
grant select on table public.money_categories to authenticated;
grant insert (name, color, limit_cents, sort_order) on table public.money_categories to authenticated;
grant update (name, color, limit_cents, sort_order) on table public.money_categories to authenticated;

grant select, delete on table public.money_transactions to authenticated;
grant insert (kind, amount_cents, category_id, note, occurred_on)
  on table public.money_transactions to authenticated;
grant update (kind, amount_cents, category_id, note, occurred_on, deleted_at)
  on table public.money_transactions to authenticated;

alter table public.money_settings enable row level security;
alter table public.money_periods enable row level security;
alter table public.money_categories enable row level security;
alter table public.money_transactions enable row level security;

create policy "money_settings: read own" on public.money_settings for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_settings: insert own" on public.money_settings for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_settings: update own" on public.money_settings for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_settings: delete own" on public.money_settings for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "money_periods: read own" on public.money_periods for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_periods: insert own" on public.money_periods for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_periods: update own" on public.money_periods for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_periods: delete own" on public.money_periods for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "money_categories: read own" on public.money_categories for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_categories: insert own" on public.money_categories for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_categories: update own" on public.money_categories for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "money_transactions: read own" on public.money_transactions for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_transactions: insert own" on public.money_transactions for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_transactions: update own" on public.money_transactions for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "money_transactions: delete own" on public.money_transactions for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

-- First-time setup in one transaction: the usual salary, savings and payday, the starter
-- categories in order, and Other last. Already set up: nothing changes (a double tap).
-- Run again after the settings were deleted, it keeps the existing Other and skips
-- names already in use.
create function public.money_setup(
  p_usual_salary_cents integer,
  p_usual_savings_cents integer,
  p_payday_day integer,
  p_names text[],
  p_colors text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_count int := coalesce(cardinality(p_names), 0);
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if v_count > 30 or v_count <> coalesce(cardinality(p_colors), 0) then
    raise exception 'up to 30 categories, each with a colour'
      using errcode = 'invalid_parameter_value';
  end if;
  if exists (select 1 from public.money_settings where user_id = v_user_id) then
    return;
  end if;

  insert into public.money_settings (user_id, usual_salary_cents, usual_savings_cents, payday_day)
  values (v_user_id, p_usual_salary_cents, p_usual_savings_cents, p_payday_day);

  insert into public.money_categories (user_id, name, color, sort_order)
  select v_user_id, c.name, c.color, c.n * 10
  from unnest(p_names, p_colors) with ordinality as c (name, color, n)
  where lower(c.name) <> 'other'
    and not exists (
      select 1 from public.money_categories m
      where m.user_id = v_user_id and m.deleted_at is null and lower(m.name) = lower(c.name)
    );

  if exists (select 1 from public.money_categories where user_id = v_user_id and is_other) then
    update public.money_categories set sort_order = (v_count + 1) * 10
    where user_id = v_user_id and is_other;
  else
    insert into public.money_categories (user_id, name, color, sort_order, is_other)
    values (v_user_id, 'Other', '#A3A6AB', (v_count + 1) * 10, true);
  end if;
end;
$$;

-- Deleting a category: its expenses (deleted ones too, so their Undo still works) move to
-- another live category of the same user, then it is soft-deleted. Other stays.
create function public.money_delete_category(p_category_id uuid, p_move_to uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_other boolean;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;

  select is_other into v_is_other from public.money_categories
  where id = p_category_id and user_id = v_user_id and deleted_at is null
  for update;
  if not found then
    raise exception 'category not found' using errcode = 'no_data_found';
  end if;
  if v_is_other then
    raise exception 'Other cannot be deleted' using errcode = 'check_violation';
  end if;

  if exists (select 1 from public.money_transactions where category_id = p_category_id) then
    -- Locked, so a delete of the target running at the same time can't slip past.
    perform 1 from public.money_categories
    where id = p_move_to and user_id = v_user_id and deleted_at is null
      and id <> p_category_id
    for update;
    if not found then
      raise exception 'move-to category not found' using errcode = 'no_data_found';
    end if;
    update public.money_transactions set category_id = p_move_to
    where category_id = p_category_id and user_id = v_user_id;
  end if;

  update public.money_categories set deleted_at = now() where id = p_category_id;
end;
$$;

-- Reordering categories: the whole list (refused otherwise), in its new order.
create function public.money_reorder_categories(p_category_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_count int := coalesce(cardinality(p_category_ids), 0);
begin
  if v_count = 0 or v_count > 100
    or array_position(p_category_ids, null) is not null
    or (select count(distinct id) from unnest(p_category_ids) as id) <> v_count then
    raise exception 'up to 100 different categories' using errcode = 'invalid_parameter_value';
  end if;
  if (select count(*) from public.money_categories
      where id = any (p_category_ids) and user_id = v_user_id and deleted_at is null)
     <> v_count
     or (select count(*) from public.money_categories
         where user_id = v_user_id and deleted_at is null) <> v_count then
    raise exception 'not every category' using errcode = 'no_data_found';
  end if;

  update public.money_categories c set sort_order = w.n * 10
  from unnest(p_category_ids) with ordinality as w (id, n)
  where c.id = w.id and c.user_id = v_user_id and c.sort_order <> w.n * 10;
end;
$$;

-- Set limits (23c) in one go: each given category gets its limit (0 = no limit).
create function public.money_set_limits(p_category_ids uuid[], p_limits integer[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_count int := coalesce(cardinality(p_category_ids), 0);
begin
  if v_count = 0 or v_count > 100 or v_count <> coalesce(cardinality(p_limits), 0)
    or array_position(p_category_ids, null) is not null
    or (select count(distinct id) from unnest(p_category_ids) as id) <> v_count then
    raise exception 'up to 100 different categories' using errcode = 'invalid_parameter_value';
  end if;
  if (select count(*) from public.money_categories
      where id = any (p_category_ids) and user_id = v_user_id and deleted_at is null)
     <> v_count then
    raise exception 'category not found' using errcode = 'no_data_found';
  end if;

  update public.money_categories c set limit_cents = nullif(w.limit_cents, 0)
  from unnest(p_category_ids, p_limits) as w (id, limit_cents)
  where c.id = w.id and c.user_id = v_user_id
    and c.limit_cents is distinct from nullif(w.limit_cents, 0);
end;
$$;

revoke execute on function public.money_setup(integer, integer, integer, text[], text[])
  from public, anon, authenticated, service_role;
grant execute on function public.money_setup(integer, integer, integer, text[], text[])
  to authenticated;
revoke execute on function public.money_delete_category(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.money_delete_category(uuid, uuid) to authenticated;
revoke execute on function public.money_reorder_categories(uuid[]) from public, anon;
grant execute on function public.money_reorder_categories(uuid[]) to authenticated;
revoke execute on function public.money_set_limits(uuid[], integer[]) from public, anon;
grant execute on function public.money_set_limits(uuid[], integer[]) to authenticated;

-- Migrations roll forward only. To undo while building:
--   drop function public.money_set_limits(uuid[], integer[]);
--   drop function public.money_reorder_categories(uuid[]);
--   drop function public.money_delete_category(uuid, uuid);
--   drop function public.money_setup(integer, integer, integer, text[], text[]);
--   drop table public.money_transactions;
--   drop function public.money_transactions_category_live();
--   drop table public.money_categories, public.money_periods, public.money_settings;
