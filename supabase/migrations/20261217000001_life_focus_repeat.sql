-- Life L4: completing a repeating task (creates the next copy), its Undo, and setting
-- today's top 3 in one go. The next dates come from lib/rules/gtd/recurrence.ts: the
-- app works them out and these functions only check that they move forward.

-- Completes an open task of the caller's. A repeating one gets its next copy: same title,
-- notes, list, project, tags, star and rule, with the given dates, linked by
-- repeated_from. The copy never takes the top 3 rank. Locked and only from open, so
-- completing twice can't make two copies.
-- SECURITY DEFINER because repeated_from is not a client column; it checks the owner
-- and is_allowed() itself.
create or replace function public.life_complete_task(
  p_task_id uuid,
  p_next_due date default null,
  p_next_show_from date default null
)
returns table (changed boolean, next_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_task public.life_tasks%rowtype;
  v_next_id uuid;
  v_list text;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;

  select * into v_task from public.life_tasks
  where id = p_task_id and user_id = v_user_id
    and completed_at is null and deleted_at is null
  for update;
  if not found then
    return query select false, null::uuid;
    return;
  end if;

  if v_task.repeat_kind is null then
    if p_next_due is not null or p_next_show_from is not null then
      raise exception 'next dates for a task that does not repeat'
        using errcode = 'invalid_parameter_value';
    end if;
  elsif (
    -- The date that repeats is a real day within about a year...
    coalesce(p_next_due, p_next_show_from) is not null
    and (p_next_due is null or (isfinite(p_next_due) and p_next_due <= current_date + 400))
    and (p_next_show_from is null
      or (isfinite(p_next_show_from) and p_next_show_from <= current_date + 400))
    -- ...and moves forward. A day or so either side of the server's date covers every
    -- time zone and day start.
    and case
      -- "Every N days after done" counts from the day it's done, so it may come before
      -- the old date (done early); it keeps a due date only if it had one.
      when v_task.repeat_kind = 'after_completion' then
        (p_next_due is null) = (v_task.due_date is null)
        and coalesce(p_next_due, p_next_show_from) > current_date - 2
      when v_task.due_date is not null then
        p_next_due > v_task.due_date
      when v_task.show_from is not null then
        p_next_due is null and p_next_show_from > v_task.show_from
      else
        -- No dates: the copy shows up on its next day.
        p_next_due is null and p_next_show_from > current_date - 2
    end
  ) is not true then
    raise exception 'the next date must be later' using errcode = 'invalid_parameter_value';
  end if;

  update public.life_tasks set completed_at = now() where id = v_task.id;

  if v_task.repeat_kind is null then
    return query select true, null::uuid;
    return;
  end if;

  -- One open copy at a time: complete, reopen from Show completed and complete again
  -- finds the copy that's already there instead of making another.
  select id into v_next_id from public.life_tasks
  where repeated_from = v_task.id and user_id = v_user_id
    and completed_at is null and deleted_at is null
  limit 1;
  if found then
    return query select true, v_next_id;
    return;
  end if;

  -- Waiting and Someday stay where they are; the rest (an Inbox item too: it has been
-- decided on) is Next, or Scheduled until its day.
  v_list := case
    when v_task.list in ('waiting', 'someday') then v_task.list
    when p_next_show_from is not null then 'scheduled'
    else 'next'
  end;

  insert into public.life_tasks (
    user_id, title, notes, list, project_id, starred, due_date, show_from,
    waiting_for, repeat_kind, repeat_weekdays, repeat_month_day, repeat_every_days,
    repeated_from, sort_order
  )
  values (
    v_user_id, v_task.title, v_task.notes, v_list, v_task.project_id, v_task.starred,
    p_next_due, p_next_show_from, v_task.waiting_for, v_task.repeat_kind,
    v_task.repeat_weekdays, v_task.repeat_month_day, v_task.repeat_every_days,
    v_task.id, v_task.sort_order
  )
  returning id into v_next_id;

  insert into public.life_task_tags (task_id, tag_id, user_id)
  select v_next_id, tag_id, v_user_id
  from public.life_task_tags
  where task_id = v_task.id and user_id = v_user_id;

  return query select true, v_next_id;
end;
$$;

revoke execute on function public.life_complete_task(uuid, date, date) from public, anon;
grant execute on function public.life_complete_task(uuid, date, date) to authenticated;

-- Reopens a done task with its top 3 rank (kept on completion). If another open task
-- took that rank meanwhile, the task comes back without it. As the Undo right after
-- completing (p_remove_next), it also removes the next copy of a repeating task while
-- that copy is still open; reopening an older task from "Show completed" leaves the
-- copy alone. Runs as the caller: RLS applies.
create or replace function public.life_reopen_task(
  p_task_id uuid,
  p_remove_next boolean default false
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.life_tasks
    where id = p_task_id and user_id = (select auth.uid())
      and completed_at is not null and deleted_at is null
  ) then
    return false;
  end if;

  if p_remove_next then
    delete from public.life_tasks
    where repeated_from = p_task_id and user_id = (select auth.uid())
      and completed_at is null and deleted_at is null;
  end if;

  begin
    update public.life_tasks set completed_at = null
    where id = p_task_id and user_id = (select auth.uid())
      and completed_at is not null and deleted_at is null;
  exception when unique_violation then
    update public.life_tasks set completed_at = null, top3_rank = null, top3_date = null
    where id = p_task_id and user_id = (select auth.uid())
      and completed_at is not null and deleted_at is null;
  end;
  return found;
end;
$$;

revoke execute on function public.life_reopen_task(uuid, boolean) from public, anon;
grant execute on function public.life_reopen_task(uuid, boolean) to authenticated;

-- Today's top 3 in tap order: clears the day's open ranks, then sets 1..n. One
-- transaction, so swapping two ranks can't trip the one-task-per-rank index halfway.
-- Completed tasks keep their rank (that's how "Top 3 done" is known), and the index only
-- covers open tasks, so "pick more" can use ranks 1–3 again. Runs as the caller.
create or replace function public.life_set_top3(p_date date, p_task_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count int := coalesce(cardinality(p_task_ids), 0);
  v_rank int;
begin
  if v_count > 3
    or array_position(p_task_ids, null) is not null
    or (select count(distinct id) from unnest(p_task_ids) as id) <> v_count then
    raise exception 'up to 3 different tasks' using errcode = 'invalid_parameter_value';
  end if;
  -- The app sends the user's today; anything far from the server's date is a mistake.
  if p_date is null or p_date not between current_date - 2 and current_date + 2 then
    raise exception 'not today' using errcode = 'invalid_parameter_value';
  end if;

  update public.life_tasks set top3_rank = null, top3_date = null
  where user_id = (select auth.uid()) and top3_date = p_date and top3_rank is not null
    and completed_at is null and deleted_at is null;

  for v_rank in 1..v_count loop
    update public.life_tasks set top3_rank = v_rank, top3_date = p_date
    where id = p_task_ids[v_rank] and user_id = (select auth.uid())
      and completed_at is null and deleted_at is null;
    if not found then
      raise exception 'task not found' using errcode = 'no_data_found';
    end if;
  end loop;
end;
$$;

revoke execute on function public.life_set_top3(date, uuid[]) from public, anon;
grant execute on function public.life_set_top3(date, uuid[]) to authenticated;

-- A day's picks, open or done: "Top 3 done" counts done ones, and the top 3 index only
-- covers open tasks.
create index life_tasks_top3_day_idx on public.life_tasks (user_id, top3_date)
  where top3_rank is not null and deleted_at is null;

-- Migrations roll forward only. To undo while building:
--   drop index public.life_tasks_top3_day_idx;
--   drop function public.life_set_top3(date, uuid[]);
--   drop function public.life_reopen_task(uuid, boolean);
--   drop function public.life_complete_task(uuid, date, date);
