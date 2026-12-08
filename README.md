# Health

Personal health app for two people: workout tracking (gym, kettlebells, shadowboxing, conditioning), habit streaks, food logging for calories and protein, and an AI trainer.

Production: https://health-workout-rho.vercel.app (sign-in limited to the allowlist).

See `CLAUDE.md` for the rules, `docs/decisions.md` for the reasons and `docs/design/` for the screens.

## Status

Phase 0 (foundation): Google login with an email allowlist, theme tokens, the Login / No access / Today shell.

Phase 1 (habits): do / avoid / amount habits with streaks, milestones and challenges, `/habits`, `/habits/new`, edit and archive, and real habit data on Today.

Phase 2a (workouts): exercise database (1,326 exercises with movement patterns), gym logging with last time, progression targets and a rest timer, exercise swap, interval timer for boxing / kettlebell / conditioning, stopwatch for mobility and YouTube, exercise detail with est. 1RM chart, and the real session on Today.

Phase 2b (weekly plan): programs with weekly targets and a template, a calendar (week and month), day swap with a rule-based verdict, routines with pre-filled target weights, missed-session prompts, and the plan on Today.

Phase 3a (food and body): onboarding with a goal profile, calorie and protein targets, weekly weigh-ins with a Body & goals chart and a 4-week check-in, and food logging (manual, barcode via Open Food Facts, saved meals, back-logging, "not fully logged" days), with real numbers on Today.

Phase 3b (AI food scan): photo, nutrition label and typed descriptions estimated by Claude Haiku through a FastAPI backend (`/api/py/*`), landing in the same confirm screen; a per-user daily scan limit; a food-scan eval set.

## Stack

- Next.js 16 (App Router, Cache Components) + TypeScript (strict) + Tailwind v4 + shadcn/ui + next-themes
- Supabase (Postgres, Auth with Google, Row-Level Security), provisioned through the Vercel Marketplace
- FastAPI (Python 3.13, managed with uv) as a Vercel Python function under `/api/py/*`, calling Claude through the Anthropic SDK
- Later: Voyage AI, LangGraph

## Setup

Requires Node 24 and [uv](https://docs.astral.sh/uv/) (it installs Python 3.13 itself).

```bash
npm install
uv sync                      # Python dependencies into .venv
vercel link
vercel env pull .env.local   # Supabase env vars injected by the integration (+ ANTHROPIC_API_KEY)
npm run dev                  # terminal 1: Next.js on :3000
npm run dev:py               # terminal 2: FastAPI on :8000 (Next rewrites /api/py/* to it)
```

`.env.example` lists every variable. Never commit `.env*` files.

### Database

Migrations live in `supabase/migrations/`. Apply them with one of:

- the Supabase SQL editor (paste each file in order), or
- `npx supabase link --project-ref <ref>` then `npx supabase db push`.

Never use `--include-seed` against the hosted project: `supabase/tests/e2e_seed.sql` (test user) and `supabase/config.jsonc` are for the local CI stack only; also never run `supabase db reset --linked` (see `docs/decisions.md`).

Then add the allowed accounts (see `supabase/seed.example.sql`) in the SQL editor, regenerate types with `npm run db:types`, and check RLS by running `supabase/tests/rls_check.sql` in the SQL editor (it rolls back and leaves no data behind).

## Scripts

| Script                            | What it does                                                        |
| --------------------------------- | ------------------------------------------------------------------- |
| `npm run dev`                     | Dev server                                                          |
| `npm run dev:py`                  | FastAPI dev server on :8000 (reloads on change)                     |
| `npm run build`                   | Production build                                                    |
| `npm run lint`                    | ESLint                                                              |
| `npm run typecheck`               | Route types + `tsc --noEmit`                                        |
| `npm run format` / `format:check` | Prettier                                                            |
| `npm test`                        | Vitest (unit tests, `lib/**`)                                       |
| `npm run test:e2e`                | Playwright smoke tests                                              |
| `npm run db:types`                | Regenerate `lib/supabase/database.types.ts` from the linked project |
| `npm run exercises:generate`      | Write a new migration with exercises changed in the pinned sources  |
| `npm run exercises:import-media`  | Upload exercise GIFs/thumbnails to the private bucket (local only)  |

A pre-commit hook runs ESLint and Prettier on staged files; GitHub Actions runs lint, typecheck, format check, unit tests, build and e2e on every push and PR. A second job, `e2e-db`, starts a local Supabase stack, runs the RLS check and the signed-in e2e tests (`E2E_SUPABASE=1 npx playwright test --project=db`; needs Docker). A `python` job runs Ruff, mypy (strict) and pytest.

### Python

| Command                                                      | What it does                                           |
| ------------------------------------------------------------ | ------------------------------------------------------ |
| `uv run pytest`                                              | Python tests (`backend/tests`, no network)             |
| `uv run ruff check` / `uv run ruff format`                   | Lint / format                                          |
| `uv run mypy`                                                | Strict type check of `backend`, `evals`, `api`         |
| `uv run --env-file .env.local python -m evals.food_scan.run` | Food-scan eval against the real model (costs a little) |

The `Evals` workflow runs the food-scan eval when `prompts/`, `evals/` or `backend/food_scan/` change. It needs the `ANTHROPIC_API_KEY` repository secret.
