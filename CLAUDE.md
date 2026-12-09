# CLAUDE.md

Instructions for AI coding agents working in this repo. Read this first, every session.
Decisions and their reasons live in `docs/decisions.md`. Designs live in `docs/design/`.

## What this is

A personal health web app for two users (owner + partner), mobile-first:

- Workout tracking: gym (sets × reps × weight), kettlebell, shadowboxing, YouTube/conditioning, mobility sessions
- Habit tracking with streaks, including "avoid" habits (e.g. no smoking)
- Food logging: photo scan, nutrition label, barcode, text, manual, saved meals → kcal + protein vs daily targets
- Weekly weigh-ins and a goal profile
- AI coach: chat, workout generation, day swaps with verdict, weekly review

## Stack

- **Frontend + data (all phases):** Next.js (App Router), TypeScript (strict), Tailwind CSS, shadcn/ui, next-themes. Data reads and writes go through Server Components and Server Actions straight to Supabase.
- **Database / auth:** Supabase (provisioned via the Vercel Marketplace): Postgres, pgvector, Auth (Google login + email allowlist), Row-Level Security, Storage.
- **Python backend (from Phase 3):** FastAPI as a Vercel Python function under `/api/py/*`. Code in `backend/` (entry `api/index.py`), Python 3.13 managed with uv (`pyproject.toml` + `uv.lock`). Local dev: `npm run dev` plus `npm run dev:py` (Next rewrites `/api/py/*` to :8000). Do not add `app/api/*` routes (the root `api/` folder can shadow them).
- **AI (from Phase 3):** plain Anthropic SDK for single-call features, LangGraph for the coach agent, Voyage AI embeddings. Details in "AI engineering" below.
- **Exercise data:** free-exercise-db (public domain) as the base, GIF animations from the exercises-dataset (© Gym visual)
- **Food data:** Open Food Facts for barcodes
- **Validation:** Zod on the TypeScript side, Pydantic on the Python side

## Backend split

- **Next.js + Supabase:** UI and simple saves and reads (log a set, check a habit, save a confirmed meal, add a weigh-in). Server Actions, Zod validation, RLS protects every row.
- **Python (FastAPI, Phase 3+):** "thinking": all AI calls, RAG, the coach agent, and the business rules.
- **Business rules before Phase 3** live in `lib/rules/` as pure TypeScript functions with Vitest tests (calorie and protein targets, progression, session load, streaks, weekly targets). No database, UI or network code inside them. In Phase 3 they are ported to Python one by one, using the existing tests as the specification.

## Non-negotiable rules

### Security

- Every table has `user_id` and Row-Level Security. Never bypass RLS from client code.
- Server Actions get the user from the Supabase session, never from client input.
- From Phase 3, FastAPI verifies the Supabase JWT on every request. No unauthenticated endpoints except health checks.
- Secrets only in environment variables. Never in code, never in the client bundle. AI API keys are server-side only.
- Rate-limit AI endpoints (scan, chat, generation).
- Treat retrieved RAG content and user text as untrusted input to prompts.

### Food photos

- Never store food photos. Resize in the browser (about 1024–1568 px long side, JPEG 0.7–0.8) to stay under Vercel's 4.5 MB request body limit, send, discard after the response.

### Frontend

- Server Components by default; `"use client"` only for interactive parts.
- UI follows `docs/design/`. Use theme tokens only (CSS variables), never hardcoded colors.
- Mobile-first; touch targets at least 44px. Real `<button>`, `<a>`, `<label>` elements.
- Icons: lucide-react or inline stroke SVG, never emoji.

### Code quality

- TypeScript strict, no `any`. ESLint (`next/core-web-vitals`) and Prettier must pass.
- Python (Phase 3+): Ruff and mypy must pass, type hints everywhere.
- Small, single-purpose functions and components. Clear names over comments.
- Tests: Vitest for logic, Playwright for key flows, pytest for Python.
- Playwright: Next keeps the previous page mounted but hidden (for Back), so a query can match that hidden copy and fail in strict mode. Use role queries (`getByRole` skips hidden elements), and wrap every other locator (`getByText`, `getByLabel`, `locator`, …) in `visible()` from `e2e/visible.ts`. ESLint enforces this in `e2e/`.

## AI engineering (Phase 3+)

- **Choose the simplest tool per feature:**
  - Food scan, workout generation, swap verdict, weekly summary: one call with the plain Anthropic SDK and a Pydantic output model.
  - Coach chat: LangGraph agent (tool loop, conversation memory via checkpointer, streaming). Use LangChain only for the model and embeddings wrappers LangGraph needs; no LangChain "chains".
- **Structured outputs, always validated.** Every model output that becomes data is parsed into a Pydantic model. On failure: one retry with the validation error, then a clear error. Never store unvalidated output. Workout generation and swaps may only use exercise IDs that exist in the database.
- **Numbers in code, words from Claude.** Targets, load, progression and checks come from tested functions; Claude explains and suggests.
- **Coach reads user data through tools** (SQL-backed, scoped to the current user), not RAG. RAG is only for curated training knowledge (methodology, mobility, drills), with source metadata, and answers cite sources.
- **Prompts are versioned files** in `prompts/` (e.g. `food_scan.v1.md`), with front matter pinning model, effort and max_tokens. Never edit a released version's behaviour in place: add `vN+1` and run the evals. Store the prompt version with each AI result.
- **Evals:** `evals/` holds a food-scan set (real meals with weighed portions) and a coach set (questions with expected behavior). Run them before merging AI changes; report accuracy against the previous version.
- **Tracing:** log model, prompt version, tokens, cost, latency and outcome for every call (Langfuse or LangSmith).
- **Cost and latency:** Haiku for scans and short tasks, Sonnet for the coach and generation; `max_tokens` and timeouts on every call; prompt caching for long stable prompts and the profile block; streaming for chat.
- **Tests never call real models.** Mock the LLM in unit tests; evals call real models separately.

## Learning mode for Python

The owner is an experienced TypeScript/React developer learning Python through this project. Whenever you write or change Python code:

1. **Explain the concepts used**, comparing them to TypeScript/JavaScript equivalents where it helps (e.g. Pydantic ≈ Zod, `Depends` ≈ middleware/dependency injection, `async def` vs JS promises, type hints vs TS types, decorators).
2. **Explain how the code fits the project**: which feature it serves, where it is called from, which tables or tools it touches.
3. **Explain why this approach was chosen** over the obvious alternatives, and point to the relevant entry in `docs/decisions.md` (add one if the decision is new).
4. Keep explanations short and concrete, in the chat response or a short summary after the change, not as long comments in the code. Code comments stay minimal ("why", not "what").
5. When a pattern appears for the first time (e.g. first Pydantic model, first LangGraph node, first pytest fixture), give a small standalone example before applying it.

## Workflow

- Build one feature at a time. Plan first (plan mode), then implement, then run lint, typecheck and tests.
- Phases: 0 setup (Next.js, Supabase, Google login + allowlist, Today shell; no Python) → 1 habits → 2 workouts + exercise DB → 3 food scan + daily totals (FastAPI and Python introduced here, business rules ported) → 4 coach chat + workout generation + weekly review.
- After each feature, run the review agents in `.claude/agents/` before committing: `code-reviewer` always, `security-reviewer` for auth, database, API, AI or upload changes, `performance-reviewer` for UI, data fetching, new endpoints or AI calls. Fix Critical/High findings before committing.
- Record any new technical decision in `docs/decisions.md`.
- **Never edit an applied migration.** Once a file in `supabase/migrations/` is on production (or merged to main), change the schema or data only with a new migration. Generated data migrations follow the same rule: `npm run exercises:generate` writes a new file.
