-- Money batch 2: totals in SQL (Home, History, Set limits, Charts) and bills.
--
-- Totals: per period and category, summed in the database so no screen is limited by
-- how many rows it fetched. Security invoker: RLS decides what is summed.
--
-- Bills: a bill owns one open Life task ("Pay <name>", due on its day). Paying it
-- (money_pay_bill) logs the expense, completes the task and creates the next one, so
-- Life's own repeat is never used for bills. A trigger stops a bill's task from being
-- completed any other way; the app shows "How much?" when it does (error MB001).

-- ---------- Totals ----------

-- Spent per period (by its start) and category, from p_from on. With p_days, only the
-- first p_days days of each period count ("this period so far" vs the same days before).
-- Expenses before the first period belong to none and are left out.
create function public.money_period_spend(p_from date, p_days integer default null)
returns table (period_start date, category_id uuid, spent_cents bigint, expenses integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.start_date, t.category_id, sum(t.amount_cents)::bigint, count(*)::integer
  from public.money_transactions t
  cross join lateral (
    select mp.start_date from public.money_periods mp
    where mp.user_id = t.user_id and mp.start_date <= t.occurred_on
    order by mp.start_date desc
    limit 1
  ) p
  where t.user_id = (select auth.uid())
    and t.deleted_at is null
    and t.kind = 'expense'
    and t.occurred_on >= p_from
    and (p_days is null or t.occurred_on < p.start_date + p_days)
  group by p.start_date, t.category_id;
$$;

-- A category's expenses over all time (the Delete sheet: "It has N expenses").
create function public.money_category_usage(p_category_id uuid)
returns table (expenses integer, total_cents bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*)::integer, coalesce(sum(amount_cents), 0)::bigint
  from public.money_transactions
  where user_id = (select auth.uid()) and category_id = p_category_id
    and deleted_at is null;
$$;

-- Noted expenses per period and note (trimmed, spaces collapsed, any case): how many,
-- and their smallest and largest amount. Feeds "repeating charges" in Charts.
create function public.money_period_notes(p_from date)
returns table (
  period_start date,
  note_key text,
  note text,
  category_id uuid,
  charges integer,
  min_cents integer,
  max_cents integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p.start_date,
    lower(regexp_replace(btrim(t.note), '\s+', ' ', 'g')),
    (array_agg(t.note order by t.occurred_on desc, t.created_at desc))[1],
    (array_agg(t.category_id order by t.occurred_on desc, t.created_at desc))[1],
    count(*)::integer,
    min(t.amount_cents),
    max(t.amount_cents)
  from public.money_transactions t
  cross join lateral (
    select mp.start_date from public.money_periods mp
    where mp.user_id = t.user_id and mp.start_date <= t.occurred_on
    order by mp.start_date desc
    limit 1
  ) p
  where t.user_id = (select auth.uid())
    and t.deleted_at is null
    and t.kind = 'expense'
    and t.note is not null
    and btrim(t.note) <> ''
    and t.occurred_on >= p_from
  group by p.start_date, lower(regexp_replace(btrim(t.note), '\s+', ' ', 'g'));
$$;

-- ---------- Bills ----------

create table public.money_bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 60),
  category_id uuid not null,
  -- the 31st means the month's last day in shorter months
  due_day smallint not null check (due_day between 1 and 31),
  repeat text not null check (repeat in ('monthly', 'every_2_months', 'yearly')),
  amount_varies boolean not null default true,
  -- planning only; the real amount is confirmed when paying
  usual_amount_cents integer check (usual_amount_cents between 1 and 100000000),
  -- the bill's open "Pay …" task; null after it was deleted in Life
  life_task_id uuid,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (category_id, user_id) references public.money_categories (id, user_id),
  foreign key (life_task_id, user_id)
    references public.life_tasks (id, user_id) on delete set null (life_task_id)
);

create index money_bills_user_idx on public.money_bills (user_id) where deleted_at is null;
-- One live bill per task (the guard trigger looks bills up by task).
create unique index money_bills_task_idx
  on public.money_bills (life_task_id) where life_task_id is not null and deleted_at is null;

create trigger money_bills_updated_at
  before update on public.money_bills
  for each row execute function public.set_updated_at();

-- An expense can be a bill's payment (set only by money_pay_bill).
alter table public.money_transactions add column bill_id uuid;
alter table public.money_transactions
  add constraint money_transactions_bill_fk
    foreign key (bill_id, user_id) references public.money_bills (id, user_id),
  add constraint money_transactions_bill_expense
    check (bill_id is null or kind = 'expense');
create index money_transactions_bill_idx
  on public.money_transactions (bill_id, occurred_on desc) where bill_id is not null;

revoke all on table public.money_bills from anon, authenticated;
-- Every write goes through the functions below (they keep the Life task in step).
grant select on table public.money_bills to authenticated;

alter table public.money_bills enable row level security;
create policy "money_bills: read own" on public.money_bills for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

-- The next due day after `p_due`: one, two or twelve months on, on `p_due_day` (or the
-- month's last day when it is shorter). Mirrored by billNextDue in lib/rules/money.
create function public.money_bill_next_due(p_due date, p_due_day integer, p_repeat text)
returns date
language sql
immutable
set search_path = ''
as $$
  with target as (
    select (date_trunc('month', p_due)
      + make_interval(months => case p_repeat
          when 'monthly' then 1 when 'every_2_months' then 2 else 12 end))::date as first_day
  )
  select first_day + (least(
    p_due_day,
    extract(day from (first_day + interval '1 month' - interval '1 day'))::integer
  ) - 1)
  from target;
$$;

-- A bill's task appears in Life a few days before it is due.
-- (show_from = due - 5; a Scheduled task counts as Next from that day.)

-- A bill's open task: refuse completing it outside money_pay_bill (MB001, the app asks
-- "How much?"), and let go of the bill when the task is deleted in Life.
create function public.money_bill_task_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.completed_at is null and new.completed_at is not null
    and coalesce(current_setting('money.paying_bill', true), '') = ''
    and exists (
      select 1 from public.money_bills
      where life_task_id = new.id and user_id = new.user_id and deleted_at is null
    ) then
    raise exception 'a bill''s task is completed by paying the bill' using errcode = 'MB001';
  end if;
  if old.deleted_at is null and new.deleted_at is not null then
    update public.money_bills set life_task_id = null
    where life_task_id = new.id and user_id = new.user_id;
  end if;
  return new;
end;
$$;
create trigger money_bill_task_guard
  before update of completed_at, deleted_at on public.life_tasks
  for each row execute function public.money_bill_task_guard();

-- Create (p_bill_id null) or edit a bill. A new bill gets its task: a new "Pay <name>"
-- due on p_first_due, or the existing task p_task_id ("This is a bill" in Life), which
-- then stops repeating on its own and is due on p_first_due. Editing renames a task
-- still called "Pay <old name>", and makes a task again if the old one was deleted.
create function public.money_save_bill(
  p_bill_id uuid,
  p_name text,
  p_category_id uuid,
  p_due_day integer,
  p_repeat text,
  p_amount_varies boolean,
  p_usual_amount_cents integer,
  p_first_due date,
  p_task_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_bill public.money_bills%rowtype;
  v_task_id uuid;
  v_name text := btrim(p_name);
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if not exists (
    select 1 from public.money_categories
    where id = p_category_id and user_id = v_user_id and deleted_at is null
  ) then
    raise exception 'category not found' using errcode = 'no_data_found';
  end if;
  if p_first_due is not null
    and (p_first_due < current_date - 400 or p_first_due > current_date + 400) then
    raise exception 'first due day out of range' using errcode = 'invalid_parameter_value';
  end if;

  if p_bill_id is null then
    if (select count(*) from public.money_bills
        where user_id = v_user_id and deleted_at is null) >= 50 then
      raise exception 'up to 50 bills' using errcode = 'invalid_parameter_value';
    end if;
    if p_first_due is null then
      raise exception 'first due day required' using errcode = 'invalid_parameter_value';
    end if;
    if p_task_id is not null then
      update public.life_tasks
      set due_date = p_first_due,
          repeat_kind = null, repeat_weekdays = null,
          repeat_month_day = null, repeat_every_days = null
      where id = p_task_id and user_id = v_user_id
        and completed_at is null and deleted_at is null
      returning id into v_task_id;
      if v_task_id is null then
        raise exception 'task not found' using errcode = 'no_data_found';
      end if;
    else
      insert into public.life_tasks (user_id, title, list, show_from, due_date)
      values (v_user_id, 'Pay ' || v_name, 'scheduled', p_first_due - 5, p_first_due)
      returning id into v_task_id;
    end if;
    insert into public.money_bills (
      user_id, name, category_id, due_day, repeat, amount_varies, usual_amount_cents,
      life_task_id
    ) values (
      v_user_id, v_name, p_category_id, p_due_day, p_repeat, p_amount_varies,
      p_usual_amount_cents, v_task_id
    ) returning id into p_bill_id;
    return p_bill_id;
  end if;

  select * into v_bill from public.money_bills
  where id = p_bill_id and user_id = v_user_id and deleted_at is null
  for update;
  if not found then
    raise exception 'bill not found' using errcode = 'no_data_found';
  end if;
  v_task_id := v_bill.life_task_id;
  if v_task_id is null then
    if p_first_due is null then
      raise exception 'first due day required' using errcode = 'invalid_parameter_value';
    end if;
    insert into public.life_tasks (user_id, title, list, show_from, due_date)
    values (v_user_id, 'Pay ' || v_name, 'scheduled', p_first_due - 5, p_first_due)
    returning id into v_task_id;
  else
    if v_name <> v_bill.name then
      update public.life_tasks set title = 'Pay ' || v_name
      where id = v_task_id and user_id = v_user_id and title = 'Pay ' || v_bill.name;
    end if;
    -- A new due day moves the open task within its month.
    if p_due_day <> v_bill.due_day then
      update public.life_tasks t
      set due_date = d.due, show_from = d.due - 5
      from (
        select make_date(
          extract(year from due_date)::int, extract(month from due_date)::int,
          least(p_due_day, extract(day from
            date_trunc('month', due_date) + interval '1 month - 1 day')::int)
        ) as due
        from public.life_tasks
        where id = v_task_id and due_date is not null
      ) d
      where t.id = v_task_id and t.user_id = v_user_id and t.completed_at is null;
    end if;
  end if;
  update public.money_bills
  set name = v_name, category_id = p_category_id, due_day = p_due_day, repeat = p_repeat,
      amount_varies = p_amount_varies, usual_amount_cents = p_usual_amount_cents,
      life_task_id = v_task_id
  where id = p_bill_id;
  return p_bill_id;
end;
$$;

-- Delete a bill; its open task too when asked, else the task stays as a plain task.
create function public.money_delete_bill(p_bill_id uuid, p_delete_task boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_task_id uuid;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  select life_task_id into v_task_id from public.money_bills
  where id = p_bill_id and user_id = v_user_id and deleted_at is null
  for update;
  if not found then
    raise exception 'bill not found' using errcode = 'no_data_found';
  end if;
  update public.money_bills set deleted_at = now(), life_task_id = null
  where id = p_bill_id;
  if p_delete_task and v_task_id is not null then
    update public.life_tasks set deleted_at = now()
    where id = v_task_id and user_id = v_user_id and completed_at is null;
  end if;
end;
$$;

-- Pay a bill: the expense (none when p_amount_cents is null: "Skip this time"), its task
-- completed, and the next "Pay …" task on the next due day after this one (moved on
-- past the payment day when paid very late). Returns what Undo (money_unpay_bill) needs.
create function public.money_pay_bill(
  p_bill_id uuid,
  p_amount_cents integer,
  p_paid_on date
)
returns table (expense_id uuid, paid_task_id uuid, next_task_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_bill public.money_bills%rowtype;
  v_task public.life_tasks%rowtype;
  v_next date;
  v_expense_id uuid;
  v_next_task_id uuid;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_paid_on is null or p_paid_on > current_date + 1 or p_paid_on < current_date - 400 then
    raise exception 'payment day out of range' using errcode = 'invalid_parameter_value';
  end if;
  select * into v_bill from public.money_bills
  where id = p_bill_id and user_id = v_user_id and deleted_at is null
  for update;
  if not found then
    raise exception 'bill not found' using errcode = 'no_data_found';
  end if;
  select * into v_task from public.life_tasks
  where id = v_bill.life_task_id and user_id = v_user_id
    and completed_at is null and deleted_at is null
  for update;
  if not found then
    raise exception 'bill has no open task' using errcode = 'no_data_found';
  end if;

  if p_amount_cents is not null then
    insert into public.money_transactions (
      user_id, kind, amount_cents, category_id, note, occurred_on, bill_id
    ) values (
      v_user_id, 'expense', p_amount_cents, v_bill.category_id, left(v_bill.name, 80),
      p_paid_on, v_bill.id
    ) returning id into v_expense_id;
  end if;

  perform set_config('money.paying_bill', v_bill.id::text, true);
  update public.life_tasks set completed_at = now() where id = v_task.id;
  perform set_config('money.paying_bill', '', true);

  v_next := public.money_bill_next_due(
    coalesce(v_task.due_date, p_paid_on), v_bill.due_day, v_bill.repeat
  );
  while v_next <= p_paid_on loop
    v_next := public.money_bill_next_due(v_next, v_bill.due_day, v_bill.repeat);
  end loop;
  insert into public.life_tasks (
    user_id, title, notes, project_id, list, show_from, due_date, sort_order
  ) values (
    v_user_id, v_task.title, v_task.notes, v_task.project_id, 'scheduled', v_next - 5,
    v_next, v_task.sort_order
  ) returning id into v_next_task_id;
  update public.money_bills set life_task_id = v_next_task_id where id = v_bill.id;

  return query select v_expense_id, v_task.id, v_next_task_id;
end;
$$;

-- Undo of money_pay_bill: removes the next task (if still untouched and open) and the
-- expense, and reopens the paid task as the bill's task.
create function public.money_unpay_bill(
  p_bill_id uuid,
  p_expense_id uuid,
  p_paid_task_id uuid,
  p_next_task_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  perform 1 from public.money_bills
  where id = p_bill_id and user_id = v_user_id and deleted_at is null
    and life_task_id = p_next_task_id
  for update;
  if not found then
    raise exception 'nothing to undo' using errcode = 'no_data_found';
  end if;
  perform 1 from public.life_tasks
  where id = p_paid_task_id and user_id = v_user_id and completed_at is not null
    and deleted_at is null;
  if not found then
    raise exception 'nothing to undo' using errcode = 'no_data_found';
  end if;

  delete from public.life_tasks
  where id = p_next_task_id and user_id = v_user_id and completed_at is null;
  update public.life_tasks set completed_at = null
  where id = p_paid_task_id and user_id = v_user_id;
  update public.money_bills set life_task_id = p_paid_task_id where id = p_bill_id;
  if p_expense_id is not null then
    delete from public.money_transactions
    where id = p_expense_id and user_id = v_user_id and bill_id = p_bill_id;
  end if;
end;
$$;

-- Deleting a category now moves its bills too (to the same category as its expenses).
create or replace function public.money_delete_category(p_category_id uuid, p_move_to uuid)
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

  if exists (select 1 from public.money_transactions where category_id = p_category_id)
    or exists (select 1 from public.money_bills where category_id = p_category_id) then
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
    update public.money_bills set category_id = p_move_to
    where category_id = p_category_id and user_id = v_user_id;
  end if;

  update public.money_categories set deleted_at = now() where id = p_category_id;
end;
$$;

revoke execute on function public.money_period_spend(date, integer) from public, anon;
grant execute on function public.money_period_spend(date, integer) to authenticated;
revoke execute on function public.money_category_usage(uuid) from public, anon;
grant execute on function public.money_category_usage(uuid) to authenticated;
revoke execute on function public.money_period_notes(date) from public, anon;
grant execute on function public.money_period_notes(date) to authenticated;
revoke execute on function public.money_bill_next_due(date, integer, text) from public, anon;
grant execute on function public.money_bill_next_due(date, integer, text) to authenticated;
revoke execute on function public.money_bill_task_guard()
  from public, anon, authenticated, service_role;
revoke execute on function public.money_save_bill(
  uuid, text, uuid, integer, text, boolean, integer, date, uuid
) from public, anon, authenticated, service_role;
grant execute on function public.money_save_bill(
  uuid, text, uuid, integer, text, boolean, integer, date, uuid
) to authenticated;
revoke execute on function public.money_delete_bill(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.money_delete_bill(uuid, boolean) to authenticated;
revoke execute on function public.money_pay_bill(uuid, integer, date)
  from public, anon, authenticated, service_role;
grant execute on function public.money_pay_bill(uuid, integer, date) to authenticated;
revoke execute on function public.money_unpay_bill(uuid, uuid, uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.money_unpay_bill(uuid, uuid, uuid, uuid) to authenticated;

-- Migrations roll forward only. To undo while building:
--   drop function public.money_unpay_bill(uuid, uuid, uuid, uuid);
--   drop function public.money_pay_bill(uuid, integer, date);
--   drop function public.money_delete_bill(uuid, boolean);
--   drop function public.money_save_bill(uuid, text, uuid, integer, text, boolean, integer, date, uuid);
--   drop trigger money_bill_task_guard on public.life_tasks;
--   drop function public.money_bill_task_guard();
--   drop function public.money_bill_next_due(date, integer, text);
--   alter table public.money_transactions drop column bill_id;
--   drop table public.money_bills;
--   drop function public.money_period_notes(date);
--   drop function public.money_category_usage(uuid);
--   drop function public.money_period_spend(date, integer);
--   (and restore money_delete_category from 20261222000001_money.sql)
