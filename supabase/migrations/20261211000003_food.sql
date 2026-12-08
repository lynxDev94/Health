-- Food logging: meals with items, saved meals for one-tap logging, and per-day flags.
--
-- Items store per-100 g values and the grams eaten; the totals are generated columns, so a
-- stored total can never disagree with its grams.

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- the user's local calendar day (profiles.timezone)
  date date not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'snack', 'dinner')),
  name text check (char_length(btrim(name)) between 1 and 80),
  source text not null check (source in ('manual', 'barcode', 'saved', 'photo', 'label', 'text')),
  -- true when the values are an estimate (photo, text), not read from a label or typed
  estimated boolean not null default false,
  created_at timestamptz not null default now()
);

create index meals_user_date_idx on public.meals (user_id, date);

create table public.meal_items (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.meals (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  position smallint not null check (position between 0 and 29),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  grams numeric(6, 1) not null check (grams > 0 and grams <= 5000),
  kcal_per_100g numeric(4, 1) not null check (kcal_per_100g between 0 and 900),
  protein_per_100g numeric(4, 1) not null check (protein_per_100g between 0 and 100),
  carbs_per_100g numeric(4, 1) not null check (carbs_per_100g between 0 and 100),
  fat_per_100g numeric(4, 1) not null check (fat_per_100g between 0 and 100),
  barcode text check (barcode ~ '^[0-9]{8,14}$'),
  kcal numeric(7, 1) generated always as (round(kcal_per_100g * grams / 100, 1)) stored,
  protein_g numeric(6, 1) generated always as (round(protein_per_100g * grams / 100, 1)) stored,
  carbs_g numeric(6, 1) generated always as (round(carbs_per_100g * grams / 100, 1)) stored,
  fat_g numeric(6, 1) generated always as (round(fat_per_100g * grams / 100, 1)) stored,
  created_at timestamptz not null default now()
);

create index meal_items_meal_idx on public.meal_items (meal_id, position);

create table public.saved_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);

create index saved_meals_user_idx on public.saved_meals (user_id, created_at desc);

create table public.saved_meal_items (
  id uuid primary key default gen_random_uuid(),
  saved_meal_id uuid not null references public.saved_meals (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  position smallint not null check (position between 0 and 29),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  grams numeric(6, 1) not null check (grams > 0 and grams <= 5000),
  kcal_per_100g numeric(4, 1) not null check (kcal_per_100g between 0 and 900),
  protein_per_100g numeric(4, 1) not null check (protein_per_100g between 0 and 100),
  carbs_per_100g numeric(4, 1) not null check (carbs_per_100g between 0 and 100),
  fat_per_100g numeric(4, 1) not null check (fat_per_100g between 0 and 100),
  barcode text check (barcode ~ '^[0-9]{8,14}$'),
  kcal numeric(7, 1) generated always as (round(kcal_per_100g * grams / 100, 1)) stored,
  protein_g numeric(6, 1) generated always as (round(protein_per_100g * grams / 100, 1)) stored
);

create index saved_meal_items_meal_idx on public.saved_meal_items (saved_meal_id, position);

-- A day the user marks "not fully logged" is left out of weekly averages.
create table public.food_days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  not_fully_logged boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

-- Validation (runs as the caller, so lookups only see rows RLS allows).

-- Back-logging up to 30 local days (one more for the UTC/local gap), one day ahead.
create or replace function public.food_date_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.date < current_date - 31 or new.date > current_date + 1 then
    raise exception 'date outside the logging window' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger meals_validate
  before insert on public.meals
  for each row execute function public.food_date_validate();

create trigger food_days_validate
  before insert or update of date on public.food_days
  for each row execute function public.food_date_validate();

create or replace function public.meal_items_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.meals where id = new.meal_id and user_id = new.user_id
  ) then
    raise exception 'meal not found' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger meal_items_validate
  before insert or update on public.meal_items
  for each row execute function public.meal_items_validate();

create or replace function public.saved_meals_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Serialises a user's concurrent inserts so the count below can't be raced.
  perform pg_advisory_xact_lock(hashtext('saved_meals:' || new.user_id::text));
  if (select count(*) from public.saved_meals where user_id = new.user_id) >= 50 then
    raise exception 'at most 50 saved meals' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger saved_meals_validate
  before insert on public.saved_meals
  for each row execute function public.saved_meals_validate();

create or replace function public.saved_meal_items_validate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.saved_meals where id = new.saved_meal_id and user_id = new.user_id
  ) then
    raise exception 'saved meal not found' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger saved_meal_items_validate
  before insert or update on public.saved_meal_items
  for each row execute function public.saved_meal_items_validate();

create trigger food_days_updated_at
  before update on public.food_days
  for each row execute function public.set_updated_at();

-- Multi-row writes: one transaction each. The app validates the items (Zod) first; the
-- column checks and triggers validate them again. All security invoker.

create or replace function public.log_meal(
  p_date date,
  p_meal_type text,
  p_name text,
  p_source text,
  p_estimated boolean,
  p_items jsonb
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

  insert into public.meals (date, meal_type, name, source, estimated)
  values (p_date, p_meal_type, nullif(btrim(p_name), ''), p_source, p_estimated)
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

create or replace function public.save_meal_template(p_name text, p_items jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_saved_id uuid;
begin
  if jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'a meal needs 1 to 30 items' using errcode = '22023';
  end if;

  insert into public.saved_meals (name) values (btrim(p_name)) returning id into v_saved_id;

  insert into public.saved_meal_items (saved_meal_id, position, name, grams, kcal_per_100g,
    protein_per_100g, carbs_per_100g, fat_per_100g, barcode)
  select v_saved_id, (i.ord - 1)::smallint, i.item ->> 'name', (i.item ->> 'grams')::numeric,
    (i.item ->> 'kcal_per_100g')::numeric, (i.item ->> 'protein_per_100g')::numeric,
    (i.item ->> 'carbs_per_100g')::numeric, (i.item ->> 'fat_per_100g')::numeric,
    nullif(i.item ->> 'barcode', '')
  from jsonb_array_elements(p_items) with ordinality as i (item, ord);

  return v_saved_id;
end;
$$;

-- One-tap logging: copies a saved meal's items into a new meal (source 'saved').
create or replace function public.log_saved_meal(
  p_saved_meal_id uuid,
  p_date date,
  p_meal_type text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_name text;
  v_meal_id uuid;
begin
  select name into v_name from public.saved_meals where id = p_saved_meal_id;
  if not found then
    raise exception 'saved meal not found' using errcode = 'P0002';
  end if;

  insert into public.meals (date, meal_type, name, source)
  values (p_date, p_meal_type, v_name, 'saved')
  returning id into v_meal_id;

  insert into public.meal_items (meal_id, position, name, grams, kcal_per_100g,
    protein_per_100g, carbs_per_100g, fat_per_100g, barcode)
  select v_meal_id, s.position, s.name, s.grams, s.kcal_per_100g, s.protein_per_100g,
    s.carbs_per_100g, s.fat_per_100g, s.barcode
  from public.saved_meal_items s
  where s.saved_meal_id = p_saved_meal_id
  order by s.position;

  return v_meal_id;
end;
$$;

-- Deletes an item, and its meal too when that was the last item.
create or replace function public.delete_meal_item(p_item_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_meal_id uuid;
begin
  delete from public.meal_items where id = p_item_id returning meal_id into v_meal_id;
  if v_meal_id is null then
    raise exception 'item not found' using errcode = 'P0002';
  end if;
  delete from public.meals m
  where m.id = v_meal_id
    and not exists (select 1 from public.meal_items i where i.meal_id = v_meal_id);
end;
$$;

revoke execute on function public.food_date_validate() from public, anon, authenticated;
revoke execute on function public.meal_items_validate() from public, anon, authenticated;
revoke execute on function public.saved_meals_validate() from public, anon, authenticated;
revoke execute on function public.saved_meal_items_validate() from public, anon, authenticated;
revoke execute on function public.log_meal(date, text, text, text, boolean, jsonb) from public, anon;
grant execute on function public.log_meal(date, text, text, text, boolean, jsonb) to authenticated;
revoke execute on function public.save_meal_template(text, jsonb) from public, anon;
grant execute on function public.save_meal_template(text, jsonb) to authenticated;
revoke execute on function public.log_saved_meal(uuid, date, text) from public, anon;
grant execute on function public.log_saved_meal(uuid, date, text) to authenticated;
revoke execute on function public.delete_meal_item(uuid) from public, anon;
grant execute on function public.delete_meal_item(uuid) to authenticated;

-- Grants: explicit and minimal. ids, owners, totals and timestamps come from the database.
revoke all on table public.meals, public.meal_items, public.saved_meals,
  public.saved_meal_items, public.food_days from anon, authenticated;

grant select, delete on table public.meals to authenticated;
grant insert (date, meal_type, name, source, estimated) on table public.meals to authenticated;
-- The date is fixed after logging (the window check runs on insert).
grant update (meal_type, name) on table public.meals to authenticated;

grant select, delete on table public.meal_items to authenticated;
grant insert (meal_id, position, name, grams, kcal_per_100g, protein_per_100g,
  carbs_per_100g, fat_per_100g, barcode) on table public.meal_items to authenticated;
grant update (grams) on table public.meal_items to authenticated;

grant select, delete on table public.saved_meals to authenticated;
grant insert (name) on table public.saved_meals to authenticated;
grant update (name) on table public.saved_meals to authenticated;

grant select, delete on table public.saved_meal_items to authenticated;
grant insert (saved_meal_id, position, name, grams, kcal_per_100g, protein_per_100g,
  carbs_per_100g, fat_per_100g, barcode) on table public.saved_meal_items to authenticated;

grant select, delete on table public.food_days to authenticated;
grant insert (date, not_fully_logged) on table public.food_days to authenticated;
-- date is included because an upsert on (user_id, date) sets every column it sends.
grant update (date, not_fully_logged) on table public.food_days to authenticated;

alter table public.meals enable row level security;
alter table public.meal_items enable row level security;
alter table public.saved_meals enable row level security;
alter table public.saved_meal_items enable row level security;
alter table public.food_days enable row level security;

create policy "meals: own rows"
  on public.meals for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "meal_items: own rows"
  on public.meal_items for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "saved_meals: own rows"
  on public.saved_meals for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "saved_meal_items: own rows"
  on public.saved_meal_items for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

create policy "food_days: own rows"
  on public.food_days for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));

-- Migrations roll forward only. To undo while building:
--   drop function public.delete_meal_item(uuid), public.log_saved_meal(uuid, date, text),
--     public.save_meal_template(text, jsonb), public.log_meal(date, text, text, text, boolean, jsonb);
--   drop table public.food_days, public.saved_meal_items, public.saved_meals,
--     public.meal_items, public.meals;
--   drop function public.saved_meal_items_validate(), public.saved_meals_validate(),
--     public.meal_items_validate(), public.food_date_validate();
