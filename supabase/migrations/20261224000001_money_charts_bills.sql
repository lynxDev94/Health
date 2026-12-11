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

alter table public.money_transactions add column bill_id uuid;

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
    and t.bill_id is null
    and t.note is not null
    and btrim(t.note) <> ''
    and t.occurred_on >= p_from
  group by p.start_date, lower(regexp_replace(btrim(t.note), '\s+', ' ', 'g'));
$$;

-- ---------- Bills ----------

create table public.money_bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (
    name = btrim(name) and char_length(name) between 1 and 60 and name !~ '[[:cntrl:]]'
  ),
  category_id uuid not null,
  -- the 31st means the month's last day in shorter months
  due_day smallint not null check (due_day between 1 and 31),
  repeat text not null check (repeat in ('monthly', 'every_2_months', 'yearly')),
  amount_varies boolean not null default true,
  -- planning only; the real amount is confirmed when paying
  usual_amount_cents integer check (usual_amount_cents between 1 and 100000000),
  -- the bill's open "Pay …" task; null after it was deleted in Life
  life_task_id uuid,
  -- the cycle the open task is for (the task's own day can be moved in Life)
  next_due date not null,
  -- the task deleted in Life, linked again if it is restored (Undo)
  released_task_id uuid,
  -- the task of the last payment (what Undo may reopen)
  last_paid_task_id uuid,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (category_id, user_id) references public.money_categories (id, user_id),
  foreign key (life_task_id, user_id)
    references public.life_tasks (id, user_id) on delete set null (life_task_id),
  foreign key (released_task_id, user_id)
    references public.life_tasks (id, user_id) on delete set null (released_task_id),
  foreign key (last_paid_task_id, user_id)
    references public.life_tasks (id, user_id) on delete set null (last_paid_task_id)
);

create index money_bills_user_idx on public.money_bills (user_id) where deleted_at is null;
-- One live bill per task (the guard trigger looks bills up by task).
create unique index money_bills_task_idx
  on public.money_bills (life_task_id) where life_task_id is not null and deleted_at is null;

create trigger money_bills_updated_at
  before update on public.money_bills
  for each row execute function public.set_updated_at();

-- An expense can be a bill's payment (set only by money_pay_bill); the column comes
-- first (the totals below leave bill payments out), its foreign key with the bills.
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

-- The Life tasks a bill payment (or skip) completed: they can't be reopened while their
-- bill has another open task (MB002). Written only by money_pay_bill / money_unpay_bill.
create table public.money_bill_paid_tasks (
  task_id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bill_id uuid not null,
  created_at timestamptz not null default now(),
  foreign key (task_id, user_id) references public.life_tasks (id, user_id) on delete cascade,
  foreign key (bill_id, user_id) references public.money_bills (id, user_id)
);

revoke all on table public.money_bill_paid_tasks from anon, authenticated;
grant select on table public.money_bill_paid_tasks to authenticated;

alter table public.money_bill_paid_tasks enable row level security;
create policy "money_bill_paid_tasks: read own" on public.money_bill_paid_tasks
  for select to authenticated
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
    select (date_trunc('month', p_due::timestamp)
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

-- A bill's tasks in Life:
--   completing its open task outside money_pay_bill is refused (MB001: the app asks
--   "How much?");
--   reopening its last paid task while a newer one is open is refused (MB002: Undo the
--   payment instead, or the bill would have two open tasks);
--   deleting the open task lets go of the bill, and restoring it (Undo) links it again
--   (or keeps it deleted if the bill has made a new task meanwhile).
-- money_pay_bill / money_unpay_bill set money.paying_bill to the task they change.
create function public.money_bill_task_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paying text := coalesce(current_setting('money.paying_bill', true), '');
  v_bill public.money_bills%rowtype;
begin
  if old.completed_at is null and new.completed_at is not null
    and v_paying <> new.id::text
    and exists (
      select 1 from public.money_bills
      where life_task_id = new.id and user_id = new.user_id and deleted_at is null
    ) then
    raise exception 'a bill''s task is completed by paying the bill' using errcode = 'MB001';
  end if;
  if old.completed_at is not null and new.completed_at is null
    and v_paying <> new.id::text
    and exists (
      select 1 from public.money_bill_paid_tasks p
      join public.money_bills b on b.id = p.bill_id
      where p.task_id = new.id and b.user_id = new.user_id and b.deleted_at is null
        and b.life_task_id is distinct from new.id
    ) then
    raise exception 'a paid bill task is reopened by undoing the payment' using errcode = 'MB002';
  end if;
  if old.deleted_at is null and new.deleted_at is not null then
    update public.money_bills set life_task_id = null, released_task_id = new.id
    where life_task_id = new.id and user_id = new.user_id and deleted_at is null;
  elsif old.deleted_at is not null and new.deleted_at is null then
    select * into v_bill from public.money_bills
    where released_task_id = new.id and user_id = new.user_id and deleted_at is null;
    if found then
      if v_bill.life_task_id is null then
        update public.money_bills set life_task_id = new.id, released_task_id = null
        where id = v_bill.id;
      else
        -- The bill made a new task meanwhile: the old one stays deleted (no second
        -- "Pay …" task that would tick without paying).
        new.deleted_at := old.deleted_at;
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger money_bill_task_guard
  before update of completed_at, deleted_at on public.life_tasks
  for each row execute function public.money_bill_task_guard();

-- Create (p_bill_id null) or edit a bill. p_next_due is the cycle the open task is for.
-- A new bill gets its task: a new "Pay <name>" due on p_next_due, or the existing task
-- p_task_id ("This is a bill" in Life), which then stops repeating on its own. Editing
-- renames a task still called "Pay <old name>", moves the open task to a new p_next_due,
-- and makes a task again if the old one was deleted.
create function public.money_save_bill(
  p_bill_id uuid,
  p_name text,
  p_category_id uuid,
  p_due_day integer,
  p_repeat text,
  p_amount_varies boolean,
  p_usual_amount_cents integer,
  p_next_due date,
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
  if p_next_due is null
    or p_next_due < current_date - 400 or p_next_due > current_date + 400 then
    raise exception 'next due day out of range' using errcode = 'invalid_parameter_value';
  end if;
  if not exists (
    select 1 from public.money_categories
    where id = p_category_id and user_id = v_user_id and deleted_at is null
  ) then
    raise exception 'category not found' using errcode = 'no_data_found';
  end if;
  -- One save at a time per user, so two at once can't pass the cap together.
  perform pg_advisory_xact_lock(hashtextextended('money_bills:' || v_user_id::text, 0));

  if p_bill_id is null then
    if (select count(*) from public.money_bills
        where user_id = v_user_id and deleted_at is null) >= 50 then
      raise exception 'up to 50 bills' using errcode = 'MB003';
    end if;
    if p_task_id is not null then
      update public.life_tasks
      set due_date = p_next_due,
          show_from = case when list = 'scheduled' then p_next_due - 5 else show_from end,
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
      values (v_user_id, 'Pay ' || v_name, 'scheduled', p_next_due - 5, p_next_due)
      returning id into v_task_id;
    end if;
    insert into public.money_bills (
      user_id, name, category_id, due_day, repeat, amount_varies, usual_amount_cents,
      life_task_id, next_due
    ) values (
      v_user_id, v_name, p_category_id, p_due_day, p_repeat, p_amount_varies,
      p_usual_amount_cents, v_task_id, p_next_due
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
    insert into public.life_tasks (user_id, title, list, show_from, due_date)
    values (v_user_id, 'Pay ' || v_name, 'scheduled', p_next_due - 5, p_next_due)
    returning id into v_task_id;
  else
    if v_name <> v_bill.name then
      update public.life_tasks set title = 'Pay ' || v_name
      where id = v_task_id and user_id = v_user_id and title = 'Pay ' || v_bill.name;
    end if;
    if p_next_due <> v_bill.next_due then
      update public.life_tasks
      set due_date = p_next_due,
          show_from = case when list = 'scheduled' then p_next_due - 5 else show_from end
      where id = v_task_id and user_id = v_user_id and completed_at is null;
    end if;
  end if;
  update public.money_bills
  set name = v_name, category_id = p_category_id, due_day = p_due_day, repeat = p_repeat,
      amount_varies = p_amount_varies, usual_amount_cents = p_usual_amount_cents,
      life_task_id = v_task_id, next_due = p_next_due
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
  update public.money_bills
  set deleted_at = now(), life_task_id = null, released_task_id = null
  where id = p_bill_id;
  if p_delete_task and v_task_id is not null then
    update public.life_tasks set deleted_at = now()
    where id = v_task_id and user_id = v_user_id and completed_at is null;
  end if;
end;
$$;

-- Pay a bill's current cycle: the expense (none when p_amount_cents is null: "Skip this
-- time"), its task completed, and the next "Pay …" task one cycle on from the bill's
-- next_due (not from the task's day, which may have been moved in Life). A bill paid
-- several cycles late asks once per cycle. Returns what Undo (money_unpay_bill) needs.
create function public.money_pay_bill(
  p_bill_id uuid,
  p_due date,
  p_amount_cents integer,
  p_paid_on date
)
returns table (expense_id uuid, paid_task_id uuid, next_task_id uuid, paid_due date)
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
  -- The cycle the app showed: a retry or a second device can't pay the next one.
  if v_bill.next_due is distinct from p_due then
    raise exception 'already paid' using errcode = 'no_data_found';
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

  perform set_config('money.paying_bill', v_task.id::text, true);
  update public.life_tasks set completed_at = now() where id = v_task.id;
  perform set_config('money.paying_bill', '', true);

  v_next := public.money_bill_next_due(v_bill.next_due, v_bill.due_day, v_bill.repeat);
  insert into public.life_tasks (
    user_id, title, notes, project_id, list, show_from, due_date, sort_order
  ) values (
    v_user_id, v_task.title, v_task.notes, v_task.project_id, 'scheduled', v_next - 5,
    v_next, v_task.sort_order
  ) returning id into v_next_task_id;
  update public.money_bills
  set life_task_id = v_next_task_id, next_due = v_next, last_paid_task_id = v_task.id
  where id = v_bill.id;
  insert into public.money_bill_paid_tasks (task_id, user_id, bill_id)
  values (v_task.id, v_user_id, v_bill.id);
  return query select v_expense_id, v_task.id, v_next_task_id, v_bill.next_due;
end;
$$;

-- Undo of money_pay_bill, within 15 minutes and while the bill is as the payment left
-- it: removes the next task and the expense, reopens the paid task (without its top 3
-- rank if another task took it) and puts the cycle back.
create function public.money_unpay_bill(
  p_bill_id uuid,
  p_expense_id uuid,
  p_paid_task_id uuid,
  p_next_task_id uuid,
  p_paid_due date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_bill public.money_bills%rowtype;
  v_rank smallint;
  v_date date;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  select * into v_bill from public.money_bills
  where id = p_bill_id and user_id = v_user_id and deleted_at is null
    and life_task_id = p_next_task_id and last_paid_task_id = p_paid_task_id
  for update;
  if not found
    or p_paid_due is null
    or public.money_bill_next_due(p_paid_due, v_bill.due_day, v_bill.repeat)
       <> v_bill.next_due then
    raise exception 'nothing to undo' using errcode = 'no_data_found';
  end if;
  perform 1 from public.life_tasks
  where id = p_paid_task_id and user_id = v_user_id and deleted_at is null
    and completed_at > now() - interval '15 minutes';
  if not found then
    raise exception 'nothing to undo' using errcode = 'no_data_found';
  end if;

  delete from public.life_tasks
  where id = p_next_task_id and user_id = v_user_id and completed_at is null;
  perform set_config('money.paying_bill', p_paid_task_id::text, true);
  select top3_rank, top3_date into v_rank, v_date
  from public.life_tasks where id = p_paid_task_id;
  if v_rank is not null and exists (
    select 1 from public.life_tasks o
    where o.user_id = v_user_id and o.id <> p_paid_task_id
      and o.completed_at is null and o.deleted_at is null
      and o.top3_rank = v_rank and o.top3_date = v_date
  ) then
    v_rank := null;
    v_date := null;
  end if;
  update public.life_tasks
  set completed_at = null, top3_rank = v_rank, top3_date = v_date
  where id = p_paid_task_id and user_id = v_user_id;
  perform set_config('money.paying_bill', '', true);
  update public.money_bills
  set life_task_id = p_paid_task_id, next_due = p_paid_due, last_paid_task_id = null
  where id = p_bill_id;
  delete from public.money_bill_paid_tasks
  where task_id = p_paid_task_id and user_id = v_user_id;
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
revoke execute on function public.money_pay_bill(uuid, date, integer, date)
  from public, anon, authenticated, service_role;
grant execute on function public.money_pay_bill(uuid, date, integer, date) to authenticated;
revoke execute on function public.money_unpay_bill(uuid, uuid, uuid, uuid, date)
  from public, anon, authenticated, service_role;
grant execute on function public.money_unpay_bill(uuid, uuid, uuid, uuid, date) to authenticated;

-- Migrations roll forward only. To undo while building:
--   drop function public.money_unpay_bill(uuid, uuid, uuid, uuid, date);
--   drop function public.money_pay_bill(uuid, date, integer, date);
--   drop function public.money_delete_bill(uuid, boolean);
--   drop function public.money_save_bill(uuid, text, uuid, integer, text, boolean, integer, date, uuid);
--   drop trigger money_bill_task_guard on public.life_tasks;
--   drop function public.money_bill_task_guard();
--   drop function public.money_bill_next_due(date, integer, text);
--   alter table public.money_transactions drop column bill_id;
--   drop table public.money_bill_paid_tasks;
--   drop table public.money_bills;
--   drop function public.money_period_notes(date);
--   drop function public.money_category_usage(uuid);
--   drop function public.money_period_spend(date, integer);
--   (and restore money_delete_category from 20261222000001_money.sql)
