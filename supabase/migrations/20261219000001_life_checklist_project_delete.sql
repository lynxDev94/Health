-- Life fixes: checklists inside tasks, and deleting a project with Undo.

-- 1. Checklist items (text + done) in a task, in the user's order. The composite foreign
-- key keeps an item on one of its owner's own tasks (owner via the task), and deleting
-- the task removes its items.
create table public.life_task_checklist (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 200),
  done boolean not null default false,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  foreign key (task_id, user_id) references public.life_tasks (id, user_id) on delete cascade
);

create index life_task_checklist_task_idx on public.life_task_checklist (task_id, position);

revoke all on table public.life_task_checklist from anon, authenticated;
grant select, delete on table public.life_task_checklist to authenticated;
grant insert (task_id, text, done, position) on table public.life_task_checklist to authenticated;
-- task_id is fixed once added: an item never moves to another task.
grant update (text, done, position) on table public.life_task_checklist to authenticated;

alter table public.life_task_checklist enable row level security;

create policy "life_task_checklist: read own" on public.life_task_checklist
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_task_checklist: insert own" on public.life_task_checklist
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_task_checklist: update own" on public.life_task_checklist
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_task_checklist: delete own" on public.life_task_checklist
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

-- Up to 50 items per task (lib/life/constants.ts CHECKLIST_MAX).
create function public.life_checklist_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.life_task_checklist where task_id = new.task_id) >= 50 then
    raise exception 'checklist full' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.life_checklist_cap() from public, anon, authenticated;

create trigger life_task_checklist_cap
  before insert on public.life_task_checklist
  for each row execute function public.life_checklist_cap();

-- A task's items in the given order (every item, each once). One statement, so a
-- reorder is all or nothing. Runs as the caller: RLS applies.
create function public.life_reorder_checklist(p_task_id uuid, p_item_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count int := coalesce(cardinality(p_item_ids), 0);
begin
  if array_position(p_item_ids, null) is not null
    or (select count(distinct id) from unnest(p_item_ids) as id) <> v_count
    or (select count(*) from public.life_task_checklist
        where task_id = p_task_id and user_id = (select auth.uid())) <> v_count
    or (select count(*) from public.life_task_checklist
        where task_id = p_task_id and user_id = (select auth.uid())
          and id = any (p_item_ids)) <> v_count then
    raise exception 'not this task''s items' using errcode = 'invalid_parameter_value';
  end if;

  update public.life_task_checklist c set position = o.n - 1
  from unnest(p_item_ids) with ordinality as o (id, n)
  where c.id = o.id and c.task_id = p_task_id and c.user_id = (select auth.uid());
end;
$$;

revoke execute on function public.life_reorder_checklist(uuid, uuid[]) from public, anon;
grant execute on function public.life_reorder_checklist(uuid, uuid[]) to authenticated;

-- 2. Completing a repeating task: as before (20261217000001_life_focus_repeat.sql), and
-- the next copy also gets the checklist, every item unticked.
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
    coalesce(p_next_due, p_next_show_from) is not null
    and (p_next_due is null or (isfinite(p_next_due) and p_next_due <= current_date + 400))
    and (p_next_show_from is null
      or (isfinite(p_next_show_from) and p_next_show_from <= current_date + 400))
    and case
      when v_task.repeat_kind = 'after_completion' then
        (p_next_due is null) = (v_task.due_date is null)
        and coalesce(p_next_due, p_next_show_from) > current_date - 2
      when v_task.due_date is not null then
        p_next_due > v_task.due_date
      when v_task.show_from is not null then
        p_next_due is null and p_next_show_from > v_task.show_from
      else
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

  select id into v_next_id from public.life_tasks
  where repeated_from = v_task.id and user_id = v_user_id
    and completed_at is null and deleted_at is null
  limit 1;
  if found then
    return query select true, v_next_id;
    return;
  end if;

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

  insert into public.life_task_checklist (task_id, user_id, text, done, position)
  select v_next_id, v_user_id, text, false, position
  from public.life_task_checklist
  where task_id = v_task.id and user_id = v_user_id;

  return query select true, v_next_id;
end;
$$;

-- 3. Deleting a project, with Undo. The project is soft-deleted (purged by the app a day
-- later, like tasks); its tasks are either soft-deleted with it (same timestamp, so Undo
-- brings back exactly those) or kept: they lose the project, and open Inbox, Next and
-- Scheduled tasks go to Next (Waiting and Someday stay). deleted_moves remembers where
-- kept tasks were, for Undo. Neither column is granted to clients.
alter table public.life_projects
  add column deleted_at timestamptz,
  add column deleted_moves jsonb;

create index life_projects_deleted_idx on public.life_projects (user_id, deleted_at)
  where deleted_at is not null;

create function public.life_delete_project(p_project_id uuid, p_delete_tasks boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := now();
  v_moves jsonb;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_delete_tasks is null then
    raise exception 'delete or keep the tasks' using errcode = 'invalid_parameter_value';
  end if;

  perform 1 from public.life_projects
  where id = p_project_id and user_id = v_user_id and deleted_at is null
  for update;
  if not found then
    return false;
  end if;

  if p_delete_tasks then
    update public.life_tasks set deleted_at = v_now
    where project_id = p_project_id and user_id = v_user_id and deleted_at is null;
  else
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', id,
      'list', list,
      'show_from', show_from,
      'moved', completed_at is null and list in ('inbox', 'scheduled')
    )), '[]'::jsonb)
    into v_moves
    from public.life_tasks
    where project_id = p_project_id and user_id = v_user_id and deleted_at is null;

    update public.life_tasks set
      project_id = null,
      list = case when completed_at is null and list in ('inbox', 'scheduled')
                  then 'next' else list end,
      show_from = case when completed_at is null and list = 'scheduled'
                       then null else show_from end
    where project_id = p_project_id and user_id = v_user_id and deleted_at is null;
  end if;

  update public.life_projects set deleted_at = v_now, deleted_moves = v_moves
  where id = p_project_id;
  return true;
end;
$$;

revoke execute on function public.life_delete_project(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.life_delete_project(uuid, boolean) to authenticated;

-- Undo for life_delete_project. Deleted tasks come back (a top 3 rank taken meanwhile is
-- dropped); kept tasks go back to the project and their list, unless they were moved or
-- given another project since.
create function public.life_restore_project(p_project_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_deleted_at timestamptz;
  v_moves jsonb;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;

  select deleted_at, deleted_moves into v_deleted_at, v_moves
  from public.life_projects
  where id = p_project_id and user_id = v_user_id and deleted_at is not null
  for update;
  if not found then
    return false;
  end if;

  update public.life_projects set deleted_at = null, deleted_moves = null
  where id = p_project_id;

  if v_moves is null then
    update public.life_tasks t set top3_rank = null, top3_date = null
    where t.project_id = p_project_id and t.user_id = v_user_id
      and t.deleted_at = v_deleted_at
      and t.top3_rank is not null and t.completed_at is null
      and exists (
        select 1 from public.life_tasks o
        where o.user_id = v_user_id and o.top3_date = t.top3_date
          and o.top3_rank = t.top3_rank
          and o.completed_at is null and o.deleted_at is null
      );
    update public.life_tasks set deleted_at = null
    where project_id = p_project_id and user_id = v_user_id
      and deleted_at = v_deleted_at;
  else
    update public.life_tasks t set
      project_id = p_project_id,
      list = m.list,
      -- Only a task the delete moved gets its date back; others keep any change since.
      show_from = case when m.moved then m.show_from else t.show_from end
    from jsonb_to_recordset(v_moves) as m (id uuid, list text, show_from date, moved boolean)
    where t.id = m.id and t.user_id = v_user_id
      and t.project_id is null and t.deleted_at is null
      and t.list = case when m.moved then 'next' else m.list end;
  end if;
  return true;
end;
$$;

revoke execute on function public.life_restore_project(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.life_restore_project(uuid) to authenticated;

-- Migrations roll forward only. To undo while building:
--   drop function public.life_restore_project(uuid);
--   drop function public.life_delete_project(uuid, boolean);
--   alter table public.life_projects drop column deleted_moves, drop column deleted_at;
--   (and re-run life_complete_task from 20261217000001_life_focus_repeat.sql)
--   drop table public.life_task_checklist;
--   drop function public.life_reorder_checklist(uuid, uuid[]);
--   drop function public.life_checklist_cap();
