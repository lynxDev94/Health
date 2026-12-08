# lib/rules

Business rules as pure TypeScript functions. Numbers the app shows (targets, streaks, load, progression) come from here, never from the model.

- Pure: no I/O, no `Date.now()`, no database. Pass "today" in as a `YYYY-MM-DD` string computed with `lib/dates/today-in-zone.ts` from the user's time zone.
- Validate inputs at the top of the function: Zod, or the plain checks in `workouts/guards.ts` for rules that also run in client components (keeps Zod out of the browser bundle).
- Every rule has a `*.test.ts` next to it. The tests are the specification: in Phase 3 each rule is ported to Python and must pass the same cases.

## Rules to port (Phase 3)

- `habits/`: streaks, schedule, today status, milestones, heatmap, `share.ts` (habit-days done share).
- `workouts/`: session load, 1RM, progression, last time, finish time, interval timer.
- `planning/`:
  - `families.ts`: pattern families and session categories.
  - `weekly-progress.ts`: done and projected counts against the targets, planned load at RPE 7.
  - `recovery.ts`: same family under 48 h.
  - `swap-verdict.ts`: the day swap verdict and its lighten change.
  - `swap-options.ts`: options by reason.
  - `plan-from-template.ts`: the rows a week is missing.
  - `missed.ts`: which missed day Today asks about.
  - `lighten.ts`: lighter target weights.
