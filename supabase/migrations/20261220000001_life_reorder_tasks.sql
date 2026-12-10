-- Life: drag to reorder tasks within a group (a project page's list section, a Next group).
-- The group's tasks swap the order positions (sort_order) they already hold, so tasks in
-- other lists and groups keep their places. When two of them share a position (new tasks
-- all start at 0), the user's open tasks are first numbered …, -30, -20, -10 in their
-- current order: below 0, so a task added later (at 0) still comes last. Runs as the
-- caller: RLS keeps it to the user's own tasks.
create function public.life_reorder_tasks(p_task_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_count int := coalesce(cardinality(p_task_ids), 0);
begin
  if v_count = 0 or v_count > 200
    or array_position(p_task_ids, null) is not null
    or (select count(distinct id) from unnest(p_task_ids) as id) <> v_count then
    raise exception 'up to 200 different tasks' using errcode = 'invalid_parameter_value';
  end if;

  if (select count(*) from public.life_tasks
      where id = any (p_task_ids) and user_id = v_user_id
        and completed_at is null and deleted_at is null) <> v_count then
    raise exception 'task not found' using errcode = 'no_data_found';
  end if;

  if exists (
    select 1 from public.life_tasks
    where id = any (p_task_ids) and user_id = v_user_id
    group by sort_order having count(*) > 1
  ) then
    update public.life_tasks t set sort_order = o.slot
    from (
      select id,
        (row_number() over (order by sort_order, created_at, id) - count(*) over () - 1)
          * 10 as slot
      from public.life_tasks
      where user_id = v_user_id and completed_at is null and deleted_at is null
    ) o
    where t.id = o.id and t.sort_order is distinct from o.slot;
  end if;

  -- The group's positions, lowest first, go to the tasks in the order given.
  update public.life_tasks t set sort_order = s.sort_order
  from unnest(p_task_ids) with ordinality as w (id, n)
  join (
    select sort_order, row_number() over (order by sort_order) as n
    from public.life_tasks
    where id = any (p_task_ids) and user_id = v_user_id
  ) s on s.n = w.n
  where t.id = w.id and t.user_id = v_user_id and t.sort_order <> s.sort_order;
end;
$$;

revoke execute on function public.life_reorder_tasks(uuid[]) from public, anon;
grant execute on function public.life_reorder_tasks(uuid[]) to authenticated;

-- Migrations roll forward only. To undo while building:
--   drop function public.life_reorder_tasks(uuid[]);
