-- Follow-along videos (yoga, stretching, mobility): a new session type, the video a
-- session, plan day or template day is about, and each user's own videos.
--
-- The curated library is a typed file in the app (lib/follow-along/videos.ts), so the
-- database knows videos only by their YouTube id: format-checked here, checked against
-- the library or the user's own videos by the server actions.

-- 1. The new session type. Routines stay set-based types only.
alter table public.workout_sessions drop constraint workout_sessions_type_check;
alter table public.workout_sessions add constraint workout_sessions_type_check
  check (type in ('gym', 'kettlebell', 'boxing', 'youtube', 'conditioning', 'mobility', 'follow_along'));
alter table public.weekly_template_days drop constraint weekly_template_days_type_check;
alter table public.weekly_template_days add constraint weekly_template_days_type_check
  check (type in ('gym', 'kettlebell', 'boxing', 'youtube', 'conditioning', 'mobility', 'follow_along'));
alter table public.planned_sessions drop constraint planned_sessions_type_check;
alter table public.planned_sessions add constraint planned_sessions_type_check
  check (type in ('gym', 'kettlebell', 'boxing', 'youtube', 'conditioning', 'mobility', 'follow_along'));

-- 2. Which video. Only follow-along rows carry one; a plan or template day may leave it
-- empty (the video is picked when the session starts).
alter table public.workout_sessions
  add column video_id text check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  add constraint workout_sessions_video check (video_id is null or type = 'follow_along');
alter table public.weekly_template_days
  add column video_id text check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  add constraint weekly_template_days_video check (video_id is null or type = 'follow_along');
alter table public.planned_sessions
  add column video_id text check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  add constraint planned_sessions_video check (video_id is null or type = 'follow_along');

grant insert (video_id) on table public.workout_sessions to authenticated;
grant insert (video_id) on table public.weekly_template_days to authenticated;
grant update (video_id) on table public.weekly_template_days to authenticated;
grant insert (video_id) on table public.planned_sessions to authenticated;
grant update (video_id) on table public.planned_sessions to authenticated;

-- 3. A user's own videos, added by link. Title and channel come from YouTube's oEmbed
-- (server side); minutes are the user's, corrected by the player once it knows.
create table public.user_videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  channel text check (char_length(channel) <= 100),
  minutes smallint not null check (minutes between 1 and 300),
  kind text not null check (kind in ('yoga', 'stretching', 'mobility')),
  level text not null check (level in ('beginner', 'intermediate', 'advanced')),
  tags text[] not null default '{}'
    check (tags <@ array['hips', 'back', 'morning', 'full_body', 'for_lifters']::text[]),
  created_at timestamptz not null default now(),
  unique (user_id, video_id)
);

create or replace function public.user_videos_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Two adds at once can't both pass the count.
  perform pg_advisory_xact_lock(hashtext('user_videos:' || new.user_id::text));
  if (select count(*) from public.user_videos where user_id = new.user_id) >= 200 then
    raise exception 'at most 200 videos' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger user_videos_validate
  before insert on public.user_videos
  for each row execute function public.user_videos_validate();

revoke execute on function public.user_videos_validate() from public, anon, authenticated;

revoke all on table public.user_videos from anon, authenticated;
grant select, delete on table public.user_videos to authenticated;
grant insert (video_id, title, channel, minutes, kind, level, tags)
  on table public.user_videos to authenticated;
grant update (minutes) on table public.user_videos to authenticated;

alter table public.user_videos enable row level security;

create policy "user_videos: own rows"
  on public.user_videos for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

-- 4. Swaps and moves carry the video along (a swap picks a type, so it clears it).
-- Same signatures as before: the grants stay.
create or replace function public.apply_swap(
  p_day_id uuid,
  -- null (left out) means rest, or no routine, reason, move or change
  p_type text default null,
  p_title text default null,
  p_routine_id uuid default null,
  p_minutes smallint default null,
  p_reason text default null,
  p_move_to_id uuid default null,
  p_lighten jsonb default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  day public.planned_sessions;
  target public.planned_sessions;
  original jsonb;
begin
  select * into day from public.planned_sessions
  where id = p_day_id and user_id = uid and status = 'planned'
  for update;
  if not found then
    raise exception 'planned day not found' using errcode = 'P0002';
  end if;

  if p_move_to_id is not null then
    select * into target from public.planned_sessions
    where id = p_move_to_id and user_id = uid and status = 'planned' and type is null
      and date > day.date
    for update;
    if not found then
      raise exception 'rest day not found' using errcode = 'P0002';
    end if;
    update public.planned_sessions set
      type = day.type, title = day.title, routine_id = day.routine_id,
      video_id = day.video_id, minutes = day.minutes, source = 'moved',
      swapped_from = jsonb_build_object('type', target.type, 'title', target.title,
        'routine_id', target.routine_id, 'minutes', target.minutes,
        'moved_from', day.date),
      lighten_family = null, lighten_pct = null
    where id = target.id;
  end if;

  -- Repeated swaps of a day keep the first plan as the original. The routine name is
  -- kept too, so the calendar can still name it if the routine is deleted later.
  original := case
    when day.source = 'swapped' and day.swapped_from is not null
      then day.swapped_from - 'moved_to'
    else jsonb_build_object('type', day.type, 'title', day.title,
      'routine_id', day.routine_id, 'minutes', day.minutes,
      'routine_name', (select name from public.routines where id = day.routine_id))
  end;
  update public.planned_sessions set
    type = p_type, title = p_title, routine_id = p_routine_id, minutes = p_minutes,
    video_id = null, source = 'swapped',
    swapped_from = original || case
      when p_move_to_id is not null then jsonb_build_object('moved_to', target.date)
      else '{}'::jsonb
    end,
    swap_reason = p_reason, lighten_family = null, lighten_pct = null
  where id = day.id;

  -- A lightened day counts as changed by hand: regenerating the plan keeps it.
  update public.planned_sessions p set
    lighten_family = l.family, lighten_pct = l.pct,
    source = case when p.source = 'template' then 'edited' else p.source end
  from jsonb_to_recordset(coalesce(p_lighten, '[]'::jsonb))
    as l(id uuid, family text, pct smallint)
  where p.id = l.id and p.user_id = uid and p.status = 'planned';
end;
$$;

create or replace function public.move_missed_to_today(
  p_missed_id uuid,
  p_today date,
  p_displace_to uuid default null,
  p_replace boolean default false
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  missed public.planned_sessions;
  today_row public.planned_sessions;
  free_row public.planned_sessions;
  displaced boolean := false;
begin
  select * into missed from public.planned_sessions
  where id = p_missed_id and user_id = uid and date < p_today
    and status = 'planned' and type is not null
  for update;
  if not found then
    raise exception 'missed day not found' using errcode = 'P0002';
  end if;
  select * into today_row from public.planned_sessions
  where user_id = uid and date = p_today
  for update;
  if not found then
    raise exception 'no plan for today' using errcode = 'P0002';
  end if;
  if today_row.source = 'moved' or exists (
    select 1 from public.workout_sessions
    where user_id = uid and (planned_session_id = today_row.id or date = p_today)
  ) then
    raise exception 'today is already taken' using errcode = '55000';
  end if;

  if today_row.type is not null then
    if p_displace_to is not null then
      select * into free_row from public.planned_sessions
      where id = p_displace_to and user_id = uid and status = 'planned' and type is null
        and date > p_today and date <= p_today + 13
      for update;
      if not found then
        raise exception 'free day not found' using errcode = 'P0002';
      end if;
      update public.planned_sessions set
        type = today_row.type, title = today_row.title, routine_id = today_row.routine_id,
        video_id = today_row.video_id, minutes = today_row.minutes, source = 'moved',
        swapped_from = jsonb_build_object('type', null, 'moved_from', p_today),
        lighten_family = null, lighten_pct = null
      where id = free_row.id;
      displaced := true;
    elsif not p_replace then
      raise exception 'today has its own session' using errcode = '55006';
    end if;
  end if;

  update public.planned_sessions set
    type = missed.type, title = missed.title, routine_id = missed.routine_id,
    video_id = missed.video_id, minutes = missed.minutes, source = 'moved', status = 'planned',
    swapped_from = jsonb_build_object('type', today_row.type, 'title', today_row.title,
      'routine_id', today_row.routine_id, 'minutes', today_row.minutes,
      'routine_name', (select name from public.routines where id = today_row.routine_id),
      'moved_from', missed.date)
      || case when displaced then jsonb_build_object('moved_to', free_row.date)
              else '{}'::jsonb end,
    lighten_family = null, lighten_pct = null
  where id = today_row.id;
  update public.planned_sessions set
    status = 'moved', missed_handled_at = now(),
    swapped_from = jsonb_build_object('moved_to', p_today)
  where id = missed.id;
end;
$$;

-- Migrations roll forward only. To undo while building:
--   drop table public.user_videos; drop function public.user_videos_validate();
--   alter table public.{workout_sessions,weekly_template_days,planned_sessions}
--     drop column video_id;  -- then restore the type checks and the two functions above
--     from 20261210000001_planning.sql
