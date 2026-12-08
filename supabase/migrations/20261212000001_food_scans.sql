-- AI food scans (Phase 3b). One row per scan attempt: the per-user limit (scans in the last
-- 24 hours) counts these rows, and each AI result keeps its prompt version and model.
-- Images and typed text are never stored; `result` holds only the validated items.
--
-- The Python backend calls these functions with the user's own JWT, so RLS applies.

create table public.food_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('photo', 'label', 'text')),
  status text not null default 'started' check (status in ('started', 'ok', 'failed')),
  prompt_version text not null check (char_length(prompt_version) between 1 and 40),
  model text not null check (char_length(model) between 1 and 60),
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  cache_read_tokens integer check (cache_read_tokens >= 0),
  cache_write_tokens integer check (cache_write_tokens >= 0),
  latency_ms integer check (latency_ms >= 0),
  error_code text check (char_length(error_code) between 1 and 40),
  result jsonb check (
    result is null or (jsonb_typeof(result) = 'array' and jsonb_array_length(result) <= 30)
  ),
  -- Not insertable or updatable by users (see grants): the limit window counts on it.
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index food_scans_user_created_idx on public.food_scans (user_id, created_at);

-- Starts a scan if the caller is under the limit for the last 24 hours. A rolling window on
-- created_at, not a calendar day: the day would depend on profiles.timezone, which users can
-- edit, so switching zones would open a fresh allowance. The advisory lock serialises one user's
-- concurrent calls, so two parallel scans can't both pass the count. Raises 42501 for users
-- not on the allowlist and HS429 at the limit. Calling it directly with a bigger limit only
-- adds rows for yourself; the AI call happens in the backend, which passes its own limit.
create or replace function public.start_food_scan(
  p_kind text,
  p_prompt_version text,
  p_model text,
  p_daily_limit integer
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_used integer;
begin
  if not (select public.is_allowed()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('food_scans:' || (select auth.uid())::text));

  select count(*) into v_used
  from public.food_scans
  where user_id = (select auth.uid()) and created_at > now() - interval '24 hours';
  if v_used >= p_daily_limit then
    raise exception 'daily scan limit reached' using errcode = 'HS429';
  end if;

  insert into public.food_scans (kind, prompt_version, model)
  values (p_kind, p_prompt_version, p_model)
  returning id into v_id;
  return v_id;
end;
$$;

-- Records how a started scan ended (once: a finished scan is not changed again).
create or replace function public.finish_food_scan(
  p_id uuid,
  p_status text,
  p_error_code text,
  p_result jsonb,
  p_input_tokens integer,
  p_output_tokens integer,
  p_cache_read_tokens integer,
  p_cache_write_tokens integer,
  p_latency_ms integer
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_status not in ('ok', 'failed') then
    raise exception 'status must be ok or failed' using errcode = '22023';
  end if;
  update public.food_scans
  set status = p_status,
    error_code = p_error_code,
    result = p_result,
    input_tokens = p_input_tokens,
    output_tokens = p_output_tokens,
    cache_read_tokens = p_cache_read_tokens,
    cache_write_tokens = p_cache_write_tokens,
    latency_ms = p_latency_ms,
    finished_at = now()
  where id = p_id and status = 'started';
  if not found then
    raise exception 'scan not found or already finished' using errcode = 'P0002';
  end if;
end;
$$;

-- A logged meal links to the scan it came from (to compare the estimate with what was saved).
alter table public.meals
  add column food_scan_id uuid references public.food_scans (id) on delete set null;

create index meals_food_scan_idx on public.meals (food_scan_id) where food_scan_id is not null;

create or replace function public.meals_scan_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.food_scan_id is not null and not exists (
    select 1 from public.food_scans
    where id = new.food_scan_id and user_id = new.user_id and status = 'ok'
  ) then
    raise exception 'food scan not found' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger meals_scan_validate
  before insert on public.meals
  for each row execute function public.meals_scan_validate();

-- log_meal gains p_food_scan_id. A new parameter means a new signature, so the old one is
-- dropped (the applied food migration stays as it is).
drop function public.log_meal(date, text, text, text, boolean, jsonb);

create function public.log_meal(
  p_date date,
  p_meal_type text,
  p_name text,
  p_source text,
  p_estimated boolean,
  p_items jsonb,
  p_food_scan_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_meal_id uuid;
begin
  if jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'a meal needs 1 to 30 items' using errcode = '22023';
  end if;

  insert into public.meals (date, meal_type, name, source, estimated, food_scan_id)
  values (p_date, p_meal_type, nullif(btrim(p_name), ''), p_source, p_estimated, p_food_scan_id)
  returning id into v_meal_id;

  insert into public.meal_items (meal_id, position, name, grams, kcal_per_100g,
    protein_per_100g, carbs_per_100g, fat_per_100g, barcode)
  select v_meal_id, (i.ord - 1)::smallint, i.item ->> 'name', (i.item ->> 'grams')::numeric,
    (i.item ->> 'kcal_per_100g')::numeric, (i.item ->> 'protein_per_100g')::numeric,
    (i.item ->> 'carbs_per_100g')::numeric, (i.item ->> 'fat_per_100g')::numeric,
    nullif(i.item ->> 'barcode', '')
  from jsonb_array_elements(p_items) with ordinality as i (item, ord);

  return v_meal_id;
end;
$$;

-- Function grants.
revoke execute on function public.meals_scan_validate() from public, anon, authenticated;
revoke execute on function public.start_food_scan(text, text, text, integer) from public, anon;
grant execute on function public.start_food_scan(text, text, text, integer) to authenticated;
revoke execute on function public.finish_food_scan(uuid, text, text, jsonb, integer, integer,
  integer, integer, integer) from public, anon;
grant execute on function public.finish_food_scan(uuid, text, text, jsonb, integer, integer,
  integer, integer, integer) to authenticated;
revoke execute on function public.log_meal(date, text, text, text, boolean, jsonb, uuid)
  from public, anon;
grant execute on function public.log_meal(date, text, text, text, boolean, jsonb, uuid)
  to authenticated;

-- Table grants. No delete: a user can't lower their own count.
revoke all on table public.food_scans from anon, authenticated;
grant select on table public.food_scans to authenticated;
grant insert (kind, prompt_version, model) on table public.food_scans to authenticated;
grant update (status, error_code, result, input_tokens, output_tokens, cache_read_tokens,
  cache_write_tokens, latency_ms, finished_at) on table public.food_scans to authenticated;

grant insert (food_scan_id) on table public.meals to authenticated;

alter table public.food_scans enable row level security;

create policy "food_scans: own rows"
  on public.food_scans for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

-- Migrations roll forward only. To undo while building:
--   drop function public.log_meal(date, text, text, text, boolean, jsonb, uuid);
--   (then recreate the six-argument log_meal from 20261211000003_food.sql and its grants)
--   drop trigger meals_scan_validate on public.meals;
--   drop function public.meals_scan_validate();
--   alter table public.meals drop column food_scan_id;
--   drop function public.finish_food_scan(uuid, text, text, jsonb, integer, integer, integer,
--     integer, integer), public.start_food_scan(text, text, text, integer);
--   drop table public.food_scans;
