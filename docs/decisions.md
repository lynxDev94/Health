# Decisions

A running log of product and technical decisions, with the reason for each. Newest at the bottom of each section.

## Product

- **Users:** two people (owner + partner). Each has their own profile, targets, data and trainer context. The exercise database is shared.
- **Mobile-first.** Phone is for logging (workouts, food, habits). Desktop gets proper layouts later for Today, Calendar, Coach and Weekly review.
- **Training is planned by weekly targets, not a fixed program.** Targets: strength sessions, each movement pattern (push, pull, squat, hinge) about twice a week, conditioning sessions, total weekly load. The weekly template is only a suggestion; any session (gym, kettlebell, shadowboxing, YouTube) counts toward the targets.
- **Session types:** gym (sets × reps × weight), kettlebell (weight + reps, or time-based), timed (shadowboxing, conditioning, YouTube: rounds/minutes + RPE). Every session gets RPE (1–10) and duration, so load = RPE × minutes is comparable across types.
- **Movement pattern tags** on exercises (hinge, squat, push, pull, carry, conditioning) drive swaps, recovery checks and weekly coverage.
- **Progression rules (in code):** all reps done → add weight next time; missed reps → repeat weight; missed twice or RPE very high → drop about 10% (deload). The user logs what they actually did; per-exercise notes give context.
- **Day swap:** code checks weekly load, pattern coverage and recovery conflicts (same pattern within about 48 h); Claude explains the verdict and suggests an adjustment.
- **Exercise swap:** alternatives come from the exercise database (same pattern + main muscle, filtered by available equipment, ranked by history). Claude picks from that list only.
- **Food logging:** photo, nutrition label, barcode, text, manual and saved meals all end on one editable confirm screen. Every entry stores its `source`. Weekly averages are shown because single-day photo estimates are noisy (±20–30%).
- **Targets:** calories from Mifflin-St Jeor TDEE minus a 300–500 kcal deficit for fat loss; protein about 1.8–2.2 g/kg in a deficit (from goal weight if a lot to lose), 1.6–1.8 g/kg at maintenance. Recalculated when weight changes.
- **Habits:** types are done/not done, quantity, and "avoid" (achieved unless a slip is logged). Shared habits between the two users are a later feature.
- **Auth:** Google login only, with an email allowlist. Onboarding collects height, weight, age, sex, goal, training days, equipment, injuries and theme.
- **Weight:** weekly weigh-ins (Monday morning, Today shows a "Weigh-in day" tile). Body & goals screen shows the weekly trend vs target pace, goal milestones every 5 kg, and optional waist measurement.
- **Goal profile:** goal weight, desired qualities (e.g. flexible, fast, strong), free-text context (e.g. heavier legs, boxing for movement), equipment, schedule, injuries. Editable anytime; injected into every coach prompt. Coach re-plans after edits.
- **Plan adjustments:** check-in every 4 weeks. If the weekly trend stalls 2–3 weeks, code suggests −100 to −200 kcal or one more conditioning session; if loss exceeds about 1% bodyweight per week, suggest eating more. The user accepts or declines.
- **Mobility:** a daily mobility habit (about 10 min) plus a "Mobility" session type for longer stretching sessions; counts toward the "flexible" goal, the coach suggests routines.
- **Timed sessions (boxing, kettlebell, YouTube) audio:** round bell at start/end, 10-second warning, rest beeps (Web Audio API); a chime when the combo changes and optional voice callouts of combos (Web Speech API, no AI) so the user doesn't need to look at the screen. Settings per session: bell on/off, voice on/off, combo change interval (30 s / 60 s / per round). Screen kept awake with the Screen Wake Lock API; timing computed from timestamps (no drift); audio unlocked by the Start tap; test iPhone silent-switch behaviour; vibration only on Android. The coach can generate a structured round plan (combos per segment, progressing across rounds) that the timer plays.
- **Coach knowledge domains:** nutrition, strength training, kettlebell training, boxing/shadowboxing, mobility and recovery. Knowledge base lives in `knowledge/<domain>/*.md`, written as our own summaries with source metadata (front matter: title, domain, source, level). Curated and small; the coach cites the document it used. Medical questions get a "see a professional" nudge.
- **Themes:** light/dark plus accent presets, stored per user. Default theme is "Bold sporty".

## Technical

- **Backend split:** Next.js Server Actions + Supabase for UI and simple saves/reads (fast, RLS-protected, no extra hop). Python (FastAPI) for AI and business rules.
- **Python arrives in Phase 3, not Phase 0.** Phases 0–2 (setup, habits, workouts) need no AI, so they ship in Next.js only. Business rules live in `lib/rules/` as pure tested TypeScript functions until Phase 3, then are ported to Python using the same tests as the specification. FastAPI runs as Vercel Python functions under `/api/py/*` (Vercel supports FastAPI with no config; Python bundles up to 500 MB).
- **FastAPI over Django:** lighter, async, built on Pydantic, and fits serverless functions better than Django's long-running server model.
- **Python learning mode:** agents explain Python concepts (compared to TypeScript), how the code fits the project, and why each approach was chosen.
- **Supabase**, provisioned through the Vercel Marketplace (one dashboard, env vars injected, unified billing), for Postgres + pgvector + Auth + Storage in one place; RLS enforces per-user data isolation. Vercel has no first-party Postgres any more; Neon + Auth.js was the alternative but means building auth and data isolation ourselves.
- **Claude for all LLM work**, Voyage AI for embeddings (Anthropic has no embedding model).
- **AI tooling per feature:** plain Anthropic SDK + Pydantic for single-call features (food scan, workout generation, swap verdict, weekly summary); LangGraph only for the coach agent (tool loop, memory, streaming). LangChain only as model/embedding wrappers inside LangGraph. Reason: simplest tool that does the job; frameworks only where state and multi-step tool use justify them.
- **AI practices:** validated structured outputs, numbers computed in code, versioned prompt files, evals (food-scan set with weighed meals, coach behavior set), tracing (Langfuse or LangSmith), model routing (Haiku/Sonnet), prompt caching, mocked LLMs in unit tests.
- **Trainer = LangGraph agent with tools** (SQL-backed reads of workouts, nutrition, habits, profile) **plus RAG** over a curated training knowledge base. A profile memory (goals, injuries, equipment, schedule) is injected into every prompt.
- **No food photo storage.** Client-side resize, process in memory, discard.
- **Exercise media:** GIFs from the exercises-dataset (© Gym visual, used with permission there; reuse is under Gym visual's terms). Fine for private use. Store in a private Supabase Storage bucket, keep the "© Gym visual" attribution, and keep `media_url` + `media_source` per exercise so the source can be swapped to public-domain free-exercise-db images or a licensed source. Optional per-exercise YouTube link (`youtube-nocookie.com` embed).
- **Repo visibility:** public during early build, private later. Do not commit the GIF files to the repo.
- **Build approach:** Claude Code with `CLAUDE.md` + plan mode per feature (not Spec Kit) for now.
- **Quality:** enforced by tooling (TypeScript strict, ESLint, Prettier, Ruff, mypy, pre-commit, GitHub Actions) plus review agents (code, security, performance) in `.claude/agents/`.

### Phase 0 foundation

- **Single Next.js app at the repo root**, no monorepo. FastAPI joins later under `/api/py/*` in the same Vercel project.
- **Next.js 16 with Cache Components and Partial Prefetching on** (the `create-next-app` defaults). Anything that reads cookies (the session) renders inside a `<Suspense>` boundary. `requireAppUser()` in `lib/auth/session.ts` is the single data-access entry point for signed-in pages, wrapped in React `cache()` so the layout and page share one check per request.
- **`proxy.ts`, not `middleware.ts`:** Next 16 renamed it. It is an optimistic check: `getClaims()` verifies the JWT signature and expiry (locally once the project uses asymmetric signing keys) and refreshes an expired session. Real authorization happens in `requireAppUser()` and RLS. Public routes: `/login`, `/no-access`, `/auth/callback`. On public routes with no auth cookie it skips Supabase entirely. Signed-out visits to private routes redirect (303) to `/login?next=<path>`. `next` is carried through OAuth in a 10-minute httpOnly cookie scoped to `/auth/callback`, so the Supabase redirect URL stays a fixed path, and it is validated with `safeNextPath`.
- **The proxy fails closed:** any error from Supabase (network, misconfiguration, missing env) counts as "no user". Private routes redirect to `/login` and never return a 500. CI relies on this, because it runs without a live Supabase project. It is covered by `lib/supabase/proxy.test.ts`.
- **Allowlist in four layers:**
  1. A Supabase **Before User Created** auth hook (`public.hook_before_user_created`) refuses to create accounts for unlisted emails, so strangers never get a session. It must be enabled in the dashboard.
  2. `/auth/callback` checks the allowlist after the code exchange and signs out refused users.
  3. `requireAppUser()` re-checks it on every signed-in render. The check returns `allowed | denied | error`. Only `denied` sends the session to `/auth/refused`, a route handler that signs it out (Server Components can't clear cookies). `error` shows a retry screen without signing out, so a transient Supabase failure never logs anyone out.
  4. RLS: `public.is_allowed()` is AND-ed into every policy. It does **not** trust the JWT `email` claim. It reads the user's row in `auth.users` via `auth.uid()` and requires a confirmed email and a Google identity. It is security definer with an empty `search_path`, so a non-allowlisted session sees no rows even if the app checks are bypassed.

  `allowed_emails` has no grants or policies for app roles at all (the app only calls `is_allowed()`); rows are managed in the SQL editor. Emails are stored lowercase, with a check constraint (no `citext` extension). Supabase Auth must have only the Google provider enabled, with anonymous sign-ins off.

- **Explicit grants only:** a migration removes Supabase's default privileges for `anon`/`authenticated` on new public tables, sequences and functions. Every table grants exactly what it needs; `profiles` allows `update` only on the editable columns. `supabase/tests/rls_check.sql` also asserts that every public table has RLS on and every policy calls `is_allowed()`.
- **Migrations roll forward only.** Each file carries a commented "undo while building" block.
- **No-access page shows the refused email** from a 5-minute httpOnly cookie scoped to `/no-access`, not from the URL, so it stays out of logs and history.
- **Profiles are created in the callback** only after the allowlist passes. There is no `auth.users` trigger, so refused accounts never get a profile row.
- **Latency:** `requireAppUser()` runs the allowlist check and the profile read in parallel. `(app)/loading.tsx` and the layout fallback show a sized skeleton so navigations paint immediately. The Vercel function region should match the Supabase region (set in Vercel → Settings → Functions).
- **`profiles.theme`** holds the accent preset (`ember|volt|gold|ice`). The added **`profiles.color_mode`** (`dark|light|system`) holds the mode. The accent is applied with a `data-accent` attribute and the mode with next-themes (`class` strategy, dark default).
- **`profiles.timezone`** (`text`, default `Europe/Vilnius`). "Today" is computed in the user's zone (`lib/dates/today-in-zone.ts`) before calling `lib/rules`. Rules only ever take `YYYY-MM-DD` strings and never read the clock.
- **The design's "accent" is shadcn's `primary` token.** shadcn's own `accent` means a subtle hover background. Accent used as text goes through `--primary-text`, which is darkened in light mode so Volt and Gold stay readable on white. Extra tokens taken from the designs: `surface`, `track`, `foreground-soft`, `border-strong`, `inverse`.
- **Generated DB types:** `npm run db:types` (`supabase gen types typescript --linked`) writes `lib/supabase/database.types.ts`, which is committed. All Supabase clients are typed with `Database`.
- **No server secrets in Phase 0:** nothing reads `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_JWT_SECRET`. Modules that touch cookies or server-only values import `server-only`.
- **Security headers** in `next.config.ts` on all routes: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Content-Security-Policy: frame-ancestors 'none'`, `X-Frame-Options: DENY`, and a `Permissions-Policy` that allows only the camera (needed later for food photos). A fuller CSP comes later, once third-party origins are known.
- **`lib/rules/` convention:** pure functions, Zod-validated input, a colocated `*.test.ts` that is the spec for the Phase 3 Python port. First rules: `weeklyStreak`, `percentOf`/`remaining`.
- **Supabase publishable key, not the anon key:** the app uses `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`), as recommended by `@supabase/ssr`. The integration also injects the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`; it is listed in `.env.example` but unused, so the legacy JWT keys can be disabled in Supabase later without code changes.

### Phase 1 habits

- **Two tables, sharing-ready:** `habits` (owner in `user_id`) and `habit_logs` (one row per habit, per user, per day: `unique (habit_id, user_id, date)`). Each log records who logged it, so partner sharing later only adds a `habit_members` table and widens the read policies; these tables don't change. Sharing is not built.
- **Habit types:** `do` (a log row means done), `amount` (`value` against `target`; the "+" button adds the habit's own `step`), `avoid` (a log row with `slip = true` breaks the streak; no row means a clean day). Avoid habits are always daily. Frequency is `daily`, `per_week` (1–6 per week) or `set_days` (ISO weekdays 1–7). Check constraints keep the fields consistent with the type and frequency.
- **`habit_logs.date` is the user's local day** (`profiles.timezone`), computed on the server. Logs are never keyed by UTC timestamps.
- **A trigger validates every log** against its habit (owner, not archived, fields match the type). It runs as the caller, so it only sees habits RLS allows. The insert policy also requires the habit to belong to the caller.
- **Type and start date are fixed after creation;** column-level `update` grants exclude them. Habits are archived, never deleted (no `delete` grant), so history stays.
- **`add_habit_amount(habit, date)`** is a `security invoker` SQL function that inserts or increments atomically, so two quick taps add up. It adds the habit's own step; the client cannot send an arbitrary amount.
- **Streak and progress rules** live in `lib/rules/habits/` (daily, set-day and avoid streaks, amount progress, milestones 1/3/7/14/30/60/90/180/365, challenge progress, "done today", heatmap levels) with Vitest tests. An open "today" never breaks a streak. Per-week habits stay in today's "x of y" until the weekly target is met.
- **Reads:** one cached query set per request: active habits, logs for the last 400 days, and the latest slip per habit via `latest_habit_slips` (avoid streaks). Today and `/habits` share it.
- **Writes:** Server Actions with Zod. Check-off _sets_ a state (done or not) instead of toggling, so retries and double taps are safe; the UI updates optimistically with `useOptimistic` and rolls back on failure. "Log a slip" and "Archive" ask for a second tap instead of a browser dialog.

### Signed-in e2e tests and the test-user seed

- **CI job `e2e-db`** starts a throwaway local Supabase stack (`npx supabase start`, Docker on the GitHub runner) that applies `supabase/migrations/` only. It checks the URLs are local, runs `supabase/tests/rls_check.sql` with `psql`, loads the test user from `supabase/tests/e2e_seed.sql` with `psql`, builds the app against the local stack, and runs the signed-in Playwright project (`habits`: create a habit, check it off, reload, still checked). It uses no secrets and never touches the production project. Docker isn't installed on the dev machine, so this job only runs in CI.
- **Auth in e2e:** `e2e/auth.setup.ts` signs the seeded user in with a password through `@supabase/ssr` (refusing any non-local Supabase URL) and saves the session cookies as Playwright storage state. Signed-in projects only exist when `E2E_SUPABASE=1`.
- **The test-user seed must never reach production:**
  - The test user (password sign-in, `e2e@example.test`) lives only in `supabase/tests/e2e_seed.sql`. It is **not** a Supabase seed file: `config.jsonc` has seeding off, so `supabase db reset` (including `--linked`) and `supabase db push --include-seed` have nothing to load. CI loads it with `psql` after checking the database URL is local.
  - The file starts with a guard that aborts if the database already has any other user, so pasting it into a real project fails.
  - **Never run `supabase db push --include-seed` or `supabase db reset --linked`**, and never paste `e2e_seed.sql` into the hosted SQL editor. Production migrations are pushed with `npx supabase db push --remote=... --yes` (no seed flag).
  - `supabase/config.jsonc` is for the local stack only (signups off, localhost URLs). Never run `supabase config push`.
  - Production keeps Google as the only provider, so even a leaked seed would not give a password login there.
  - Supabase Branching and the Supabase GitHub integration must stay **off** for this project: both would apply this repo's local config (and any seed) automatically.
- **Avoid streaks are uncapped:** they need only the start date and the latest slip, which `latest_habit_slips(p_today)` (security invoker, one row per habit, partial index on slips) returns however old it is. A no-smoking streak keeps counting past any log window.
- **Known limits (follow-ups):** do/amount streaks and "best" streaks are computed from the last 400 days of logs (paged past PostgREST's 1000-row cap), so they can't show more than about 400 days. Moving streak stats into a SQL function would remove the limit and shrink each request. Taps re-render only the current page (`refresh()`); create, edit and archive revalidate the whole app.

### Hosting region: Frankfurt (2026-12-08)

- **Supabase runs in `eu-central-1` (Frankfurt)** as project `supabase-purple-umbrella` (created through the Vercel Marketplace). The earlier `us-east-1` project was deleted. **Vercel functions run in `fra1`** (Settings → Functions; the Hobby plan allows one region), so functions and the database sit in the same region.
- **Why:** latency from Vilnius, where both users are (Frankfurt is much closer than us-east-1, and every page makes several database round trips), and EU data residency for personal health data.
- **Moving the project** was: new Supabase project in the target region, `vercel env pull`, all migrations with `supabase db push --remote=<db url>` (no seed), `rls_check.sql`, `npm run db:types`, then dashboard setup: Site URL and the two `/auth/callback` redirect URLs, Email provider off (Google only, anonymous sign-ins off), the Before User Created hook on `public.hook_before_user_created`, the allowlist rows, and the Vercel function region. Then redeploy.
