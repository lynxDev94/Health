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
- **Themes:** light/dark plus accent presets, stored per user. Default theme is "Bold sporty".

## Technical

- **Next.js + FastAPI in one Vercel project.** Vercel's Python runtime supports FastAPI with no config; Python function bundles can be up to 500 MB.
- **Supabase** for Postgres + pgvector + Auth in one place; RLS enforces per-user data isolation.
- **Claude for all LLM work**, Voyage AI for embeddings (Anthropic has no embedding model).
- **Trainer = LangGraph agent with tools** (SQL-backed reads of workouts, nutrition, habits, profile) **plus RAG** over a curated training knowledge base. A profile memory (goals, injuries, equipment, schedule) is injected into every prompt.
- **No food photo storage.** Client-side resize, process in memory, discard.
- **Exercise media:** GIFs from the exercises-dataset (© Gym visual, used with permission there; reuse is under Gym visual's terms). Fine for private use. Store in a private Supabase Storage bucket, keep the "© Gym visual" attribution, and keep `media_url` + `media_source` per exercise so the source can be swapped to public-domain free-exercise-db images or a licensed source. Optional per-exercise YouTube link (`youtube-nocookie.com` embed).
- **Repo visibility:** public during early build, private later. Do not commit the GIF files to the repo.
- **Build approach:** Claude Code with `CLAUDE.md` + plan mode per feature (not Spec Kit) for now.
- **Quality:** enforced by tooling (TypeScript strict, ESLint, Prettier, Ruff, mypy, pre-commit, GitHub Actions) plus review agents (code, security, performance) in `.claude/agents/`.
