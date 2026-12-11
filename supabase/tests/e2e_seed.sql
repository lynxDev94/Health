-- LOCAL STACK ONLY. Loaded with psql by the CI e2e-db job, after it checks the stack is local.
-- It is deliberately NOT in config.jsonc's seed paths, so `supabase db reset` and
-- `supabase db push --include-seed` never load it.
--
-- Never load this into production: never paste it into the hosted SQL editor. It creates a
-- password user, which production must not have (production allows Google sign-in only).
-- See docs/decisions.md.
--
-- The e2e user is a confirmed account whose app metadata lists the "google" provider, so
-- public.is_allowed() accepts it; it signs in with a password only on the local stack.
-- Credentials (test values, local only) are mirrored in e2e/test-user.ts.

-- Guard: refuse to run on any database that already has real users.
do $$
begin
  if exists (
    select 1 from auth.users
    where id not in ('00000000-0000-4000-8000-00000000e2e0', '00000000-0000-4000-8000-00000000e2e1')
  ) then
    raise exception 'e2e_seed.sql refused: this database already has users (not a fresh local stack)';
  end if;
end $$;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-4000-8000-00000000e2e0',
  'authenticated',
  'authenticated',
  'e2e@example.test',
  extensions.crypt('e2e-local-only-password', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email","google"]}',
  '{"full_name":"E2E Tester"}',
  now(), now(), '', '', '', ''
);

insert into auth.identities (
  id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
) values (
  gen_random_uuid(),
  '00000000-0000-4000-8000-00000000e2e0',
  '00000000-0000-4000-8000-00000000e2e0',
  '{"sub":"00000000-0000-4000-8000-00000000e2e0","email":"e2e@example.test","email_verified":true}',
  'email',
  now(), now(), now()
);

-- A Google identity too: some GoTrue paths rebuild app_metadata.providers from identities,
-- and is_allowed() requires "google" there.
insert into auth.identities (
  id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
) values (
  gen_random_uuid(),
  'e2e-google-sub',
  '00000000-0000-4000-8000-00000000e2e0',
  '{"sub":"e2e-google-sub","email":"e2e@example.test","email_verified":true}',
  'google',
  now(), now(), now()
);

insert into public.allowed_emails (email) values ('e2e@example.test');

-- Onboarded (Phase 3a), so the specs land on Today rather than onboarding.
-- day_start_hour 0: the specs work out "today" as the UTC date, at any hour CI runs.
insert into public.profiles (
  user_id, display_name, timezone, day_start_hour, sex, birth_year, height_cm, activity_level, training_days,
  goal_direction, goal_weight_kg, qualities, equipment, onboarded_at
) values (
  '00000000-0000-4000-8000-00000000e2e0', 'E2E Tester', 'UTC', 0, 'male', 1990, 180, 'desk', 4,
  'lose', 80, '{strong}', '{gym}', now()
);

insert into public.weigh_ins (user_id, date, weight_kg)
values ('00000000-0000-4000-8000-00000000e2e0', current_date - 7, 90);

-- Phase 2b: an active program with default targets, two routines and a template with a
-- session on every weekday, so the planning e2e finds a planned session whatever day CI
-- runs on.
insert into public.programs (id, user_id, name, is_active)
values ('00000000-0000-4000-8000-00000000e201', '00000000-0000-4000-8000-00000000e2e0', 'My plan', true);

insert into public.weekly_targets (program_id, user_id)
values ('00000000-0000-4000-8000-00000000e201', '00000000-0000-4000-8000-00000000e2e0');

insert into public.routines (id, user_id, name, type) values
  ('00000000-0000-4000-8000-00000000e211', '00000000-0000-4000-8000-00000000e2e0', 'Push day', 'gym'),
  ('00000000-0000-4000-8000-00000000e212', '00000000-0000-4000-8000-00000000e2e0', 'Pull + legs', 'gym');

insert into public.routine_exercises
  (routine_id, user_id, exercise_id, position, target_sets, target_reps, rest_seconds)
values
  ('00000000-0000-4000-8000-00000000e211', '00000000-0000-4000-8000-00000000e2e0', '0025', 0, 3, 8, 120),
  ('00000000-0000-4000-8000-00000000e211', '00000000-0000-4000-8000-00000000e2e0', '0091', 1, 3, 10, 90),
  ('00000000-0000-4000-8000-00000000e212', '00000000-0000-4000-8000-00000000e2e0', '0027', 0, 3, 8, 90),
  ('00000000-0000-4000-8000-00000000e212', '00000000-0000-4000-8000-00000000e2e0', '0652', 1, 3, 6, 90),
  ('00000000-0000-4000-8000-00000000e212', '00000000-0000-4000-8000-00000000e2e0', '0043', 2, 3, 8, 120);

insert into public.weekly_template_days
  (program_id, user_id, weekday, type, title, routine_id, minutes, note)
values
  ('00000000-0000-4000-8000-00000000e201', '00000000-0000-4000-8000-00000000e2e0', 1, 'gym', 'Push day', '00000000-0000-4000-8000-00000000e211', 55, null),
  ('00000000-0000-4000-8000-00000000e201', '00000000-0000-4000-8000-00000000e2e0', 2, 'boxing', 'Shadowboxing', null, 35, null),
  ('00000000-0000-4000-8000-00000000e201', '00000000-0000-4000-8000-00000000e2e0', 3, 'gym', 'Pull + legs', '00000000-0000-4000-8000-00000000e212', 60, null),
  ('00000000-0000-4000-8000-00000000e201', '00000000-0000-4000-8000-00000000e2e0', 4, 'mobility', 'Mobility', null, 20, null),
  ('00000000-0000-4000-8000-00000000e201', '00000000-0000-4000-8000-00000000e2e0', 5, 'gym', 'Push day', '00000000-0000-4000-8000-00000000e211', 55, null),
  ('00000000-0000-4000-8000-00000000e201', '00000000-0000-4000-8000-00000000e2e0', 6, 'kettlebell', 'Kettlebell', null, 30, null),
  ('00000000-0000-4000-8000-00000000e201', '00000000-0000-4000-8000-00000000e2e0', 7, 'youtube', 'YouTube workout', null, 30, 'any follow-along');

-- A second user who has not been through onboarding (e2e/onboarding.db.spec.ts). The
-- profile row exists, as the auth callback creates it on first sign-in.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-4000-8000-00000000e2e1',
  'authenticated',
  'authenticated',
  'onboard@example.test',
  extensions.crypt('onboard-local-only-password', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email","google"]}',
  '{"full_name":"New Tester"}',
  now(), now(), '', '', '', ''
);

insert into auth.identities (
  id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
) values
  (
    gen_random_uuid(),
    '00000000-0000-4000-8000-00000000e2e1',
    '00000000-0000-4000-8000-00000000e2e1',
    '{"sub":"00000000-0000-4000-8000-00000000e2e1","email":"onboard@example.test","email_verified":true}',
    'email',
    now(), now(), now()
  ),
  (
    gen_random_uuid(),
    'e2e-google-sub-onboard',
    '00000000-0000-4000-8000-00000000e2e1',
    '{"sub":"e2e-google-sub-onboard","email":"onboard@example.test","email_verified":true}',
    'google',
    now(), now(), now()
  );

insert into public.allowed_emails (email) values ('onboard@example.test');

insert into public.profiles (user_id, display_name, timezone, day_start_hour)
values ('00000000-0000-4000-8000-00000000e2e1', 'New Tester', 'UTC', 0);

-- A finished AI scan for the main test user. e2e/food-scan.db.spec.ts mocks the Python API
-- (no real model in tests) and returns this id, so saving the meal can link to it.
insert into public.food_scans (id, user_id, kind, status, prompt_version, model)
values ('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-00000000e2e0',
  'photo', 'ok', 'food_scan.v1', 'e2e-mock');

-- Two habits started 20 days ago, so e2e/habit-days.db.spec.ts can change past days
-- (a new habit starts today). The spec puts every day it changes back.
insert into public.habits (user_id, name, type, frequency, start_date) values
  ('00000000-0000-4000-8000-00000000e2e0', 'Seeded walk', 'do', 'daily', current_date - 20),
  ('00000000-0000-4000-8000-00000000e2e0', 'Seeded no sugar', 'avoid', 'daily', current_date - 20);

-- A third user, onboarded but with no program, template or planned days yet: the first-time
-- planning specs (e2e/calendar-first-time.db.spec.ts) start from here and reset to it.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-4000-8000-00000000e2e2',
  'authenticated',
  'authenticated',
  'plan@example.test',
  extensions.crypt('plan-local-only-password', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email","google"]}',
  '{"full_name":"Plan Tester"}',
  now(), now(), '', '', '', ''
);

insert into auth.identities (
  id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
) values
  (
    gen_random_uuid(),
    '00000000-0000-4000-8000-00000000e2e2',
    '00000000-0000-4000-8000-00000000e2e2',
    '{"sub":"00000000-0000-4000-8000-00000000e2e2","email":"plan@example.test","email_verified":true}',
    'email',
    now(), now(), now()
  ),
  (
    gen_random_uuid(),
    'e2e-google-sub-plan',
    '00000000-0000-4000-8000-00000000e2e2',
    '{"sub":"e2e-google-sub-plan","email":"plan@example.test","email_verified":true}',
    'google',
    now(), now(), now()
  );

insert into public.allowed_emails (email) values ('plan@example.test');

insert into public.profiles (
  user_id, display_name, timezone, day_start_hour, sex, birth_year, height_cm, activity_level, training_days,
  goal_direction, goal_weight_kg, qualities, equipment, onboarded_at
) values (
  '00000000-0000-4000-8000-00000000e2e2', 'Plan Tester', 'UTC', 0, 'female', 1994, 168, 'desk', 3,
  'maintain', 62, '{strong}', '{bodyweight}', now()
);
