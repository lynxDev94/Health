-- Life: areas for projects (Business, Home, Health…), project order, and convert-to-note
-- (task → note, and its Undo) as one transaction each.

-- 1. Areas. Own rows only (RLS), like every life_ table. The colour is one of a fixed
--    palette; names are unique per user, case-insensitively, among areas not deleted.
create table public.life_areas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 30),
  color text not null check (color in (
    '#FF7A2E', '#7CC4FF', '#C6F25B', '#E05BD6', '#FFD23F', '#5BE0B3', '#B28CFF', '#A3A6AB'
  )),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  -- soft delete, so "Delete" can be undone; old ones are purged by the app
  deleted_at timestamptz,
  -- the projects the delete took out of the area, for Undo (written by life_delete_area)
  deleted_projects uuid[],
  unique (id, user_id)
);

create unique index life_areas_user_name_idx on public.life_areas (user_id, lower(name))
  where deleted_at is null;
create index life_areas_user_idx on public.life_areas (user_id, sort_order)
  where deleted_at is null;

-- A project's area: the owner's own area only (composite key), unset if the area goes.
alter table public.life_projects add column area_id uuid;
alter table public.life_projects
  add constraint life_projects_area_fk foreign key (area_id, user_id)
  references public.life_areas (id, user_id) on delete set null (area_id);
create index life_projects_area_idx on public.life_projects (area_id) where area_id is not null;

-- Not into a deleted area either (the FK alone allows the owner's deleted ones).
create function public.life_projects_area_live()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.area_id is not null and exists (
    select 1 from public.life_areas where id = new.area_id and deleted_at is not null
  ) then
    raise exception 'area is deleted' using errcode = 'foreign_key_violation';
  end if;
  return new;
end;
$$;
create trigger life_projects_area_live
  before insert or update of area_id on public.life_projects
  for each row execute function public.life_projects_area_live();

-- Projects were shown by sort_order (all 0) then name: number them in that order.
update public.life_projects p set sort_order = o.n * 10
from (
  select id, row_number() over (partition by user_id order by sort_order, name, id) as n
  from public.life_projects
) o
where p.id = o.id;

revoke all on table public.life_areas from anon, authenticated;
-- Deleting (and Undo) goes through life_delete_area / life_restore_area, which keep the
-- list of projects to put back: deleted_at and deleted_projects are not client columns.
grant select, delete on table public.life_areas to authenticated;
grant insert (name, color, sort_order) on table public.life_areas to authenticated;
grant update (name, color, sort_order) on table public.life_areas to authenticated;
grant insert (area_id) on table public.life_projects to authenticated;
grant update (area_id) on table public.life_projects to authenticated;

alter table public.life_areas enable row level security;

create policy "life_areas: read own" on public.life_areas for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_areas: insert own" on public.life_areas for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_areas: update own" on public.life_areas for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_areas: delete own" on public.life_areas for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

-- 2. Deleting an area keeps its projects, without an area; Undo puts the same ones back.
create function public.life_delete_area(p_area_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_projects uuid[];
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;

  perform 1 from public.life_areas
  where id = p_area_id and user_id = v_user_id and deleted_at is null
  for update;
  if not found then
    return false;
  end if;

  with moved as (
    update public.life_projects set area_id = null
    where area_id = p_area_id and user_id = v_user_id
    returning id
  )
  select coalesce(array_agg(id), '{}') into v_projects from moved;

  update public.life_areas set deleted_at = now(), deleted_projects = v_projects
  where id = p_area_id;
  return true;
end;
$$;

-- Undo for life_delete_area: the area, and its projects unless they were given another
-- area since (or deleted). A name taken meanwhile by a new area refuses (unique_violation).
create function public.life_restore_area(p_area_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_projects uuid[];
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;

  select deleted_projects into v_projects from public.life_areas
  where id = p_area_id and user_id = v_user_id and deleted_at is not null
  for update;
  if not found then
    return false;
  end if;

  update public.life_areas set deleted_at = null, deleted_projects = null
  where id = p_area_id;
  update public.life_projects set area_id = p_area_id
  where id = any (coalesce(v_projects, '{}')) and user_id = v_user_id
    and area_id is null and deleted_at is null;
  return true;
end;
$$;

-- 3. Reordering (drag, Move up / Move down): the given rows swap the positions they hold,
--    like life_reorder_tasks. Projects: the visible ones (a status tab, maybe one area).
create function public.life_reorder_projects(p_project_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_count int := coalesce(cardinality(p_project_ids), 0);
begin
  if v_count = 0 or v_count > 200
    or array_position(p_project_ids, null) is not null
    or (select count(distinct id) from unnest(p_project_ids) as id) <> v_count then
    raise exception 'up to 200 different projects' using errcode = 'invalid_parameter_value';
  end if;

  if (select count(*) from public.life_projects
      where id = any (p_project_ids) and user_id = v_user_id and deleted_at is null)
     <> v_count then
    raise exception 'project not found' using errcode = 'no_data_found';
  end if;

  -- Shared positions (new projects before numbering): number them all in display order.
  if exists (
    select 1 from public.life_projects
    where id = any (p_project_ids) and user_id = v_user_id
    group by sort_order having count(*) > 1
  ) then
    update public.life_projects p set sort_order = o.n * 10
    from (
      select id, row_number() over (order by sort_order, name, id) as n
      from public.life_projects
      where user_id = v_user_id and deleted_at is null
    ) o
    where p.id = o.id and p.sort_order is distinct from o.n * 10;
  end if;

  update public.life_projects p set sort_order = s.sort_order
  from unnest(p_project_ids) with ordinality as w (id, n)
  join (
    select sort_order, row_number() over (order by sort_order) as n
    from public.life_projects
    where id = any (p_project_ids) and user_id = v_user_id
  ) s on s.n = w.n
  where p.id = w.id and p.user_id = v_user_id and p.sort_order <> s.sort_order;
end;
$$;

-- Areas: the whole list (refused otherwise), in its new order.
create function public.life_reorder_areas(p_area_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_count int := coalesce(cardinality(p_area_ids), 0);
begin
  if v_count = 0 or v_count > 100
    or array_position(p_area_ids, null) is not null
    or (select count(distinct id) from unnest(p_area_ids) as id) <> v_count then
    raise exception 'up to 100 different areas' using errcode = 'invalid_parameter_value';
  end if;

  if (select count(*) from public.life_areas
      where id = any (p_area_ids) and user_id = v_user_id and deleted_at is null)
     <> v_count then
    raise exception 'area not found' using errcode = 'no_data_found';
  end if;
  -- The whole list: a stale screen (an area added elsewhere) must not tie positions.
  if (select count(*) from public.life_areas
      where user_id = v_user_id and deleted_at is null) <> v_count then
    raise exception 'not every area' using errcode = 'no_data_found';
  end if;

  update public.life_areas a set sort_order = w.n * 10
  from unnest(p_area_ids) with ordinality as w (id, n)
  where a.id = w.id and a.user_id = v_user_id and a.sort_order <> w.n * 10;
end;
$$;

-- 4. Convert to note, and its Undo, each in one transaction. The note text (title, notes,
--    checklist, cut to fit) is built by the app (lib/life/note-from-task.ts).
--    The task is soft-deleted with the note's creation time: that pairs them for Undo.
create function public.life_convert_task_to_note(
  p_task_id uuid,
  p_title text,
  p_body text,
  p_project_id uuid,
  p_tag_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_project_id uuid;
  v_note_id uuid;
  v_created_at timestamptz;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if coalesce(cardinality(p_tag_ids), 0) > 20 then
    raise exception 'up to 20 tags' using errcode = 'invalid_parameter_value';
  end if;
  if p_title is null or char_length(btrim(p_title)) not between 1 and 120
    or char_length(coalesce(p_body, '')) > 20000 then
    raise exception 'title or body too long' using errcode = 'invalid_parameter_value';
  end if;

  perform 1 from public.life_tasks
  where id = p_task_id and user_id = v_user_id and deleted_at is null
  for update;
  if not found then
    raise exception 'task not found' using errcode = 'no_data_found';
  end if;

  -- The user's own project, still there; otherwise the note has none.
  select id into v_project_id from public.life_projects
  where id = p_project_id and user_id = v_user_id and deleted_at is null;

  insert into public.life_notes (user_id, title, body, project_id)
  values (v_user_id, p_title, coalesce(p_body, ''), v_project_id)
  returning id, created_at into v_note_id, v_created_at;

  insert into public.life_note_tags (note_id, tag_id, user_id)
  select v_note_id, t.id, v_user_id
  from public.life_tags t
  where t.id = any (coalesce(p_tag_ids, '{}')) and t.user_id = v_user_id;

  update public.life_tasks set deleted_at = v_created_at where id = p_task_id;
  return v_note_id;
end;
$$;

-- Undo: the same task row comes back (star, top 3 pick, dates, position, checklist), then
-- the note is soft-deleted. Only a note under 15 minutes old, with the task it was made
-- from. If the task's top 3 place was taken meanwhile, it comes back without it.
create function public.life_undo_convert_to_note(p_task_id uuid, p_note_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_created_at timestamptz;
begin
  if v_user_id is null or not public.is_allowed() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;

  select created_at into v_created_at from public.life_notes
  where id = p_note_id and user_id = v_user_id and deleted_at is null
    and created_at >= now() - interval '15 minutes'
  for update;
  if not found then
    raise exception 'note not found' using errcode = 'no_data_found';
  end if;

  perform 1 from public.life_tasks
  where id = p_task_id and user_id = v_user_id and deleted_at = v_created_at
  for update;
  if not found then
    raise exception 'task not found' using errcode = 'no_data_found';
  end if;

  begin
    update public.life_tasks set deleted_at = null where id = p_task_id;
  exception when unique_violation then
    update public.life_tasks set deleted_at = null, top3_rank = null, top3_date = null
    where id = p_task_id;
  end;

  update public.life_notes set deleted_at = now() where id = p_note_id;
end;
$$;

revoke execute on function public.life_delete_area(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.life_delete_area(uuid) to authenticated;
revoke execute on function public.life_restore_area(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.life_restore_area(uuid) to authenticated;
revoke execute on function public.life_reorder_projects(uuid[]) from public, anon;
grant execute on function public.life_reorder_projects(uuid[]) to authenticated;
revoke execute on function public.life_reorder_areas(uuid[]) from public, anon;
grant execute on function public.life_reorder_areas(uuid[]) to authenticated;
revoke execute on function public.life_convert_task_to_note(uuid, text, text, uuid, uuid[])
  from public, anon, authenticated, service_role;
grant execute on function public.life_convert_task_to_note(uuid, text, text, uuid, uuid[])
  to authenticated;
revoke execute on function public.life_undo_convert_to_note(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.life_undo_convert_to_note(uuid, uuid) to authenticated;

-- Migrations roll forward only. To undo while building:
--   drop trigger life_projects_area_live on public.life_projects;
--   drop function public.life_projects_area_live();
--   drop function public.life_undo_convert_to_note(uuid, uuid);
--   drop function public.life_convert_task_to_note(uuid, text, text, uuid, uuid[]);
--   drop function public.life_reorder_areas(uuid[]);
--   drop function public.life_reorder_projects(uuid[]);
--   drop function public.life_restore_area(uuid);
--   drop function public.life_delete_area(uuid);
--   alter table public.life_projects drop column area_id;
--   drop table public.life_areas;
