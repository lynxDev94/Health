# Health

Personal health app for two people: workout tracking (gym, kettlebells, shadowboxing, conditioning), habit streaks, food logging for calories and protein, and an AI trainer.

See `CLAUDE.md` for the rules, `docs/decisions.md` for the reasons and `docs/design/` for the screens.

## Status

Phase 0 (foundation): Google login with an email allowlist, theme tokens, the Login / No access / Today shell.

## Stack

- Next.js 16 (App Router, Cache Components) + TypeScript (strict) + Tailwind v4 + shadcn/ui + next-themes
- Supabase (Postgres, Auth with Google, Row-Level Security), provisioned through the Vercel Marketplace
- Later: FastAPI on Vercel, Claude, Voyage AI, LangGraph

## Setup

Requires Node 24.

```bash
npm install
vercel link
vercel env pull .env.local   # Supabase env vars injected by the integration
npm run dev
```

`.env.example` lists every variable. Never commit `.env*` files.

### Database

Migrations live in `supabase/migrations/`. Apply them with one of:

- the Supabase SQL editor (paste each file in order), or
- `npx supabase link --project-ref <ref>` then `npx supabase db push`.

Then add the allowed accounts (see `supabase/seed.example.sql`) in the SQL editor, regenerate types with `npm run db:types`, and check RLS by running `supabase/tests/rls_check.sql` in the SQL editor (it rolls back and leaves no data behind).

## Scripts

| Script                            | What it does                                                        |
| --------------------------------- | ------------------------------------------------------------------- |
| `npm run dev`                     | Dev server                                                          |
| `npm run build`                   | Production build                                                    |
| `npm run lint`                    | ESLint                                                              |
| `npm run typecheck`               | Route types + `tsc --noEmit`                                        |
| `npm run format` / `format:check` | Prettier                                                            |
| `npm test`                        | Vitest (unit tests, `lib/**`)                                       |
| `npm run test:e2e`                | Playwright smoke tests                                              |
| `npm run db:types`                | Regenerate `lib/supabase/database.types.ts` from the linked project |

A pre-commit hook runs ESLint and Prettier on staged files; GitHub Actions runs lint, typecheck, format check, unit tests, build and e2e on every push and PR.
