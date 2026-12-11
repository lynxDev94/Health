# lib/rules

Business rules as pure TypeScript functions. Numbers the app shows (targets, streaks, load, progression) come from here, never from the model.

- Pure: no I/O, no `Date.now()`, no database. Pass "today" in as a `YYYY-MM-DD` string computed with `lib/dates/user-today.ts` (the user's time zone and the hour their day starts, `dates/day-boundary.ts`).
- Validate inputs at the top of the function: Zod, or the plain checks in `guards.ts` for rules that also run in client components (keeps Zod out of the browser bundle).
- Every rule has a `*.test.ts` next to it. The tests are the specification: in Phase 3 each rule is ported to Python and must pass the same cases.

## Rules to port (Phase 3)

- `dates/day-boundary.ts`: which day an instant counts for (time zone, day start hour).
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
  - `targets-from-days.ts`: weekly targets from days per week (onboarding).
- `nutrition/`:
  - `bmr.ts`: Mifflin-St Jeor and age from birth year.
  - `tdee.ts`: activity factor and TDEE.
  - `calorie-target.ts`: deficit or surplus, adjustment, floor, rounding.
  - `protein-target.ts`: g/kg by goal, reference weight.
  - `daily-targets.ts`: kcal, protein and pace together.
  - `portion.ts`: per-100 g scaling.
  - `day-totals.ts`: summing macros.
  - `weekly-average.ts`: average intake over fully logged days.
- `body/`:
  - `weight-trend.ts`: weekly series, changes and pace.
  - `target-pace.ts`: the target line.
  - `milestones.ts`: 5 kg marks and goal progress.
  - `adjustment.ts`: the 4-week calorie check-in.
  - `weigh-in-due.ts`: when the weigh-in tile shows.
- `money/budget.ts`: pay periods (planned = salary − savings, left, spent per category), the expected payday (typical period length, or the usual payday clamped to short months), safe to spend per day, "usual" per category (last 3 finished periods) and suggested limits (+5 %, up to the next €10).
- `gtd/`:
  - `effective-list.ts`: a scheduled task counts as Next from its show-from day.
  - `focus.ts`: today's top 3 and the rest of Focus, and the Today card preview.
  - `lists.ts`: list counts, Waiting's follow-up state, Scheduled's week and month groups, grouping by project or tag, project stats (next actions, done, no next action).
- `plan/`:
  - `occurrences.ts`: an item's days in a range (daily, weekly on chosen weekdays, monthly with the 31st clamped, `repeat_until`), skipped and done days, the day's order.
  - `month-grid.ts`: Monday-first weeks, each day's first colour, dots, past and today.
  - `day-layout.ts`: the Day view's first hour and overlapping items side by side.
  - `upcoming.ts`: the next 7 days (5 items) and the 14-day "Show more".
