# lib/rules

Business rules as pure TypeScript functions. Numbers the app shows (targets, streaks, load, progression) come from here, never from the model.

- Pure: no I/O, no `Date.now()`, no database. Pass "today" in as a `YYYY-MM-DD` string computed with `lib/dates/today-in-zone.ts` from the user's time zone.
- Validate inputs with Zod at the top of the function.
- Every rule has a `*.test.ts` next to it. The tests are the specification: in Phase 3 each rule is ported to Python and must pass the same cases.
