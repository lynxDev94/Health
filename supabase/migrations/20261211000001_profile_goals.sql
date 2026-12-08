-- Goal profile on profiles: body data for the targets, goals, training setup, and the
-- calorie settings. All nullable until onboarding sets onboarded_at; the app requires the
-- target fields before it lets onboarding finish.

alter table public.profiles
  add column sex text check (sex in ('male', 'female')),
  add column birth_year smallint check (birth_year between 1920 and 2020),
  add column height_cm numeric(4, 1) check (height_cm between 120 and 230),
  add column activity_level text check (activity_level in ('desk', 'on_feet', 'physical')),
  add column training_days smallint check (training_days between 1 and 7),
  add column also_do text[] not null default '{}' check (
    also_do <@ array['shadowboxing', 'youtube', 'running', 'yoga']::text[]
  ),
  add column goal_direction text check (goal_direction in ('lose', 'maintain', 'gain')),
  add column goal_weight_kg numeric(5, 1) check (goal_weight_kg between 35 and 250),
  add column qualities text[] not null default '{}' check (
    qualities <@ array['strong', 'fast', 'flexible', 'lean', 'stamina']::text[]
  ),
  add column goal_context text check (char_length(goal_context) <= 1000),
  add column equipment text[] not null default '{}' check (
    equipment <@ array['gym', 'kettlebells', 'dumbbells', 'pull_up_bar', 'bodyweight']::text[]
  ),
  add column kettlebell_kg smallint[] not null default '{}' check (
    kettlebell_kg <@ array[4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 44, 48]::smallint[]
  ),
  add column injuries text check (char_length(injuries) <= 500),
  -- fat-loss deficit below TDEE (kcal/day)
  add column deficit_kcal smallint not null default 500 check (deficit_kcal between 300 and 500),
  -- sum of accepted 4-week check-in adjustments (kcal/day)
  add column calorie_adjustment_kcal smallint not null default 0
    check (calorie_adjustment_kcal between -600 and 600),
  -- ISO weekday, 1 = Monday
  add column weigh_in_weekday smallint not null default 1 check (weigh_in_weekday between 1 and 7),
  add column onboarded_at timestamptz;

grant update (sex, birth_year, height_cm, activity_level, training_days, also_do,
  goal_direction, goal_weight_kg, qualities, goal_context, equipment, kettlebell_kg, injuries,
  deficit_kcal, calorie_adjustment_kcal, weigh_in_weekday, onboarded_at)
  on table public.profiles to authenticated;

-- Migrations roll forward only. To undo while building:
--   alter table public.profiles drop column sex, drop column birth_year, drop column height_cm,
--     drop column activity_level, drop column training_days, drop column also_do,
--     drop column goal_direction, drop column goal_weight_kg, drop column qualities,
--     drop column goal_context, drop column equipment, drop column kettlebell_kg,
--     drop column injuries, drop column deficit_kcal, drop column calorie_adjustment_kcal,
--     drop column weigh_in_weekday, drop column onboarded_at;
