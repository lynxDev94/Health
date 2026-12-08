# lib/rules

Business rules as pure TypeScript functions. Numbers the app shows (targets, streaks, load, progression) come from here, never from the model.

- Pure: no I/O, no `Date.now()`, no database. Pass "today" in as a `YYYY-MM-DD` string computed with `lib/dates/today-in-zone.ts` from the user's time zone.
- Validate inputs at the top of the function: Zod, or the plain checks in `workouts/guards.ts` for rules that also run in client components (keeps Zod out of the browser bundle).
- Every rule has a `*.test.ts` next to it. The tests are the specification: in Phase 3 each rule is ported to Python and must pass the same cases.
