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
