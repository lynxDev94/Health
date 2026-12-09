-- Life (GTD) space: projects, tags, tasks and notes. Each user has their own rows (RLS);
-- nothing is shared between users.
--
-- Same-owner links use composite foreign keys (child.user_id must equal parent.user_id),
-- so a task can never point at another user's project, tag or task, whatever the client
-- sends. "Scheduled" tasks become Next on their show_from day when read
-- (lib/rules/gtd/effective-list.ts); no job moves rows.

create table public.life_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  notes text check (char_length(notes) <= 4000),
  status text not null default 'active' check (status in ('active', 'someday', 'done')),
  target_date date,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index life_projects_user_status_idx on public.life_projects (user_id, status);

-- Stored without the "@" the UI shows; unique per user, case-insensitively.
create table public.life_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 32 and name !~ '[[:space:]@,]'),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create unique index life_tags_user_name_idx on public.life_tags (user_id, lower(name));

create table public.life_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  notes text check (char_length(notes) <= 4000),
  list text not null default 'inbox'
    check (list in ('inbox', 'next', 'waiting', 'scheduled', 'someday')),
  project_id uuid,
  starred boolean not null default false,
  -- Today's top 3: a rank for one local day. Older days' ranks are ignored, not cleared.
  top3_rank smallint check (top3_rank between 1 and 3),
  top3_date date,
  due_date date,
  -- Scheduled: hidden until this local day.
  show_from date,
  waiting_for text check (char_length(btrim(waiting_for)) between 1 and 80),
  follow_up_date date,
  -- Recurrence; the next date comes from lib/rules/gtd/recurrence.ts.
  repeat_kind text check (repeat_kind in ('daily', 'weekly', 'monthly', 'after_completion')),
  -- ISO weekdays, 1 = Monday … 7 = Sunday
  repeat_weekdays smallint[] check (
    cardinality(repeat_weekdays) between 1 and 7
    and repeat_weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
  ),
  repeat_month_day smallint check (repeat_month_day between 1 and 31),
  repeat_every_days smallint check (repeat_every_days between 1 and 365),
  -- the task whose completion created this one (Undo removes it again)
  repeated_from uuid,
  -- where it was captured: the app, or the iPhone Shortcut (Phase L3)
  source text not null default 'app' check (source in ('app', 'shortcut')),
  completed_at timestamptz,
  -- soft delete, so "Delete" can be undone; old ones are purged by the app
  deleted_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),

  foreign key (project_id, user_id)
    references public.life_projects (id, user_id) on delete set null (project_id),
  foreign key (repeated_from, user_id)
    references public.life_tasks (id, user_id) on delete set null (repeated_from),

  constraint life_tasks_top3_fields check ((top3_rank is null) = (top3_date is null)),
  constraint life_tasks_scheduled_needs_date check (list <> 'scheduled' or show_from is not null),
  constraint life_tasks_repeat_fields check (
    (repeat_kind is not distinct from 'weekly') = (repeat_weekdays is not null)
    and (repeat_kind is not distinct from 'monthly') = (repeat_month_day is not null)
    and (repeat_kind is not distinct from 'after_completion') = (repeat_every_days is not null)
  )
);

-- Open tasks per list in their order (every list screen, the hub counts, Focus).
create index life_tasks_open_idx on public.life_tasks (user_id, list, sort_order, created_at)
  where completed_at is null and deleted_at is null;
-- "Show completed" and the weekly review.
create index life_tasks_completed_idx on public.life_tasks (user_id, completed_at desc)
  where completed_at is not null and deleted_at is null;
create index life_tasks_project_idx on public.life_tasks (project_id) where project_id is not null;
create index life_tasks_repeated_from_idx on public.life_tasks (repeated_from)
  where repeated_from is not null;
-- One open task per rank and day.
create unique index life_tasks_top3_idx on public.life_tasks (user_id, top3_date, top3_rank)
  where top3_rank is not null and completed_at is null and deleted_at is null;

create table public.life_task_tags (
  task_id uuid not null,
  tag_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (task_id, tag_id),
  foreign key (task_id, user_id) references public.life_tasks (id, user_id) on delete cascade,
  foreign key (tag_id, user_id) references public.life_tags (id, user_id) on delete cascade
);

create index life_task_tags_tag_idx on public.life_task_tags (tag_id);

create table public.life_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  -- markdown
  body text not null default '' check (char_length(body) <= 20000),
  project_id uuid,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (project_id, user_id)
    references public.life_projects (id, user_id) on delete set null (project_id)
);

create index life_notes_user_idx on public.life_notes (user_id, updated_at desc)
  where deleted_at is null;
create index life_notes_project_idx on public.life_notes (project_id) where project_id is not null;

create table public.life_note_tags (
  note_id uuid not null,
  tag_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (note_id, tag_id),
  foreign key (note_id, user_id) references public.life_notes (id, user_id) on delete cascade,
  foreign key (tag_id, user_id) references public.life_tags (id, user_id) on delete cascade
);

create index life_note_tags_tag_idx on public.life_note_tags (tag_id);

create trigger life_projects_updated_at
  before update on public.life_projects
  for each row execute function public.set_updated_at();
create trigger life_tasks_updated_at
  before update on public.life_tasks
  for each row execute function public.set_updated_at();
create trigger life_notes_updated_at
  before update on public.life_notes
  for each row execute function public.set_updated_at();

-- Grants: explicit and minimal (default privileges are revoked project-wide).
revoke all on table
  public.life_projects, public.life_tags, public.life_tasks, public.life_task_tags,
  public.life_notes, public.life_note_tags
  from anon, authenticated;

-- id, user_id (default auth.uid()) and timestamps are set by the database.
grant select, delete on table public.life_projects to authenticated;
grant insert (name, notes, status, target_date, sort_order)
  on table public.life_projects to authenticated;
grant update (name, notes, status, target_date, sort_order)
  on table public.life_projects to authenticated;

grant select, delete on table public.life_tags to authenticated;
grant insert (name) on table public.life_tags to authenticated;
grant update (name) on table public.life_tags to authenticated;

-- source and repeated_from are not client columns: only the capture endpoint (L3) and
-- the completion function (L4) set them.
grant select, delete on table public.life_tasks to authenticated;
grant insert (
  title, notes, list, project_id, starred, top3_rank, top3_date, due_date, show_from,
  waiting_for, follow_up_date, repeat_kind, repeat_weekdays, repeat_month_day,
  repeat_every_days, completed_at, sort_order
) on table public.life_tasks to authenticated;
grant update (
  title, notes, list, project_id, starred, top3_rank, top3_date, due_date, show_from,
  waiting_for, follow_up_date, repeat_kind, repeat_weekdays, repeat_month_day,
  repeat_every_days, completed_at, deleted_at, sort_order
) on table public.life_tasks to authenticated;

grant select, delete on table public.life_task_tags to authenticated;
grant insert (task_id, tag_id) on table public.life_task_tags to authenticated;

grant select, delete on table public.life_notes to authenticated;
grant insert (title, body, project_id) on table public.life_notes to authenticated;
grant update (title, body, project_id, deleted_at) on table public.life_notes to authenticated;

grant select, delete on table public.life_note_tags to authenticated;
grant insert (note_id, tag_id) on table public.life_note_tags to authenticated;

alter table public.life_projects enable row level security;
alter table public.life_tags enable row level security;
alter table public.life_tasks enable row level security;
alter table public.life_task_tags enable row level security;
alter table public.life_notes enable row level security;
alter table public.life_note_tags enable row level security;

-- Every table: own rows only, allowlisted users only. The composite foreign keys keep
-- links inside one user's rows (a foreign key check doesn't go through RLS, so the
-- policies alone wouldn't).
create policy "life_projects: read own" on public.life_projects for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_projects: insert own" on public.life_projects for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_projects: update own" on public.life_projects for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_projects: delete own" on public.life_projects for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "life_tags: read own" on public.life_tags for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_tags: insert own" on public.life_tags for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_tags: update own" on public.life_tags for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_tags: delete own" on public.life_tags for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "life_tasks: read own" on public.life_tasks for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_tasks: insert own" on public.life_tasks for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_tasks: update own" on public.life_tasks for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_tasks: delete own" on public.life_tasks for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "life_task_tags: read own" on public.life_task_tags for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_task_tags: insert own" on public.life_task_tags for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_task_tags: delete own" on public.life_task_tags for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "life_notes: read own" on public.life_notes for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_notes: insert own" on public.life_notes for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_notes: update own" on public.life_notes for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_notes: delete own" on public.life_notes for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "life_note_tags: read own" on public.life_note_tags for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_note_tags: insert own" on public.life_note_tags for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
create policy "life_note_tags: delete own" on public.life_note_tags for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()));

-- Migrations roll forward only. To undo while building:
--   drop table public.life_note_tags, public.life_notes, public.life_task_tags,
--     public.life_tasks, public.life_tags, public.life_projects;
