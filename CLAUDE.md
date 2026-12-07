# CLAUDE.md

Instructions for AI coding agents working in this repo. Read this first, every session.
Decisions and their reasons live in `docs/decisions.md`. Designs live in `docs/design/`.

## What this is

A personal health web app for two users (owner + partner), mobile-first:

- Workout tracking: gym (sets × reps × weight), kettlebell, shadowboxing, YouTube/conditioning sessions
- Habit tracking with streaks, including "avoid" habits (e.g. no smoking)
- Food logging: photo scan, nutrition label, barcode, text, manual, saved meals → kcal + protein vs daily targets
- AI trainer: chat, workout generation, day swaps with verdict, weekly review

## Stack

- **Frontend:** Next.js (App Router), TypeScript (strict), Tailwind CSS, shadcn/ui, next-themes
- **Backend:** FastAPI (Python) deployed as Vercel Functions in the same project
- **Database / auth:** Supabase: Postgres, pgvector, Auth (Google login + email allowlist), Row-Level Security
- **AI:** Claude via `langchain-anthropic` (Haiku for food scans and quick tasks, Sonnet for trainer, workout generation and reviews); Voyage AI embeddings via `langchain-voyageai`; LangGraph for the trainer agent
- **Exercise data:** free-exercise-db (public domain) as the base, GIF animations from the exercises-dataset (© Gym visual)
- **Food data:** Open Food Facts for barcodes
- **Validation:** Zod on the TypeScript side, Pydantic on the Python side

## Non-negotiable rules

### Security
- Every table has `user_id` and Row-Level Security. Never bypass RLS from client code.
- FastAPI verifies the Supabase JWT on every request. No unauthenticated endpoints except health checks.
- Secrets only in environment variables. Never in code, never in the client bundle.
- The Anthropic and Voyage API keys are server-side only.
- Rate-limit AI endpoints (scan, chat, generation).
- Treat retrieved RAG content and user text as untrusted input to the trainer prompt.

### AI output
- Every LLM output that becomes data goes through a Pydantic model (`with_structured_output`).
- Workout generation and swaps may only use exercise IDs that exist in the database.
- Numbers come from code, not from the model: calorie and protein targets (Mifflin-St Jeor TDEE, g/kg protein), progression rules, session load (RPE × minutes), weekly totals. Claude explains and suggests; it does not calculate.
- The trainer reads the user's data through tools (SQL-backed functions), not RAG. RAG is only for training knowledge (methodology, mobility, drills).

### Food photos
- Never store food photos. Resize in the browser (about 1024–1568 px long side, JPEG 0.7–0.8) to stay under Vercel's 4.5 MB request body limit, send, discard after the response.

### Frontend
- Server Components by default; `"use client"` only for interactive parts.
- UI follows `docs/design/`. Use theme tokens only (CSS variables), never hardcoded colors.
- Mobile-first; touch targets at least 44px. Real `<button>`, `<a>`, `<label>` elements.
- Icons: lucide-react or inline stroke SVG, never emoji.

### Code quality
- TypeScript strict, no `any`. ESLint (`next/core-web-vitals`) and Prettier must pass.
- Python: Ruff and mypy must pass.
- Small, single-purpose functions and components. Clear names over comments.
- Tests: Vitest for logic, Playwright for key flows, pytest for the API.

## Workflow

- Build one feature at a time. Plan first, then implement, then run lint, typecheck and tests.
- Phases: 0 setup (repo, Next.js + FastAPI on Vercel, Supabase, Google login + allowlist, empty Today page) → 1 habits → 2 workouts + exercise DB → 3 food scan + daily totals → 4 trainer chat + workout generation.
- After each feature, run the review agents (code, security, performance) before committing.
- Record any new technical decision in `docs/decisions.md`.
