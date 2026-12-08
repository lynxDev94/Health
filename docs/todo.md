# To do

- [ ] **Settings page** (design 13): log out, theme switcher (accent preset and light/dark/system, saved in `profiles.theme` / `profiles.color_mode`).
- [ ] **Desktop login layout:** the login and no-access screens are phone-only today; give them a proper wide-screen layout.
- [ ] **`Date.now()` prerender check:** production logs show "Next.js encountered the unstable value `Date.now()` while prerendering" on `/`, coming from Supabase session loading. Find out whether it affects rendering and move the read behind a dynamic boundary if needed.
- [ ] **Step sync from iPhone and Android:** fill the steps amount habit automatically from Apple Health / Google Health Connect instead of tapping "+".

## Workouts follow-ups (Phase 2a review, Medium)

- [x] **Keep timer state across navigation:** the interval timer, stopwatch and rest timer live in client state; "Minimise", a reload or opening exercise info resets them. Persist `{startedAt, pausedMs, pausedAt}` and the config in `sessionStorage` per session id.
- [x] **Forgotten gym session:** a session left open overnight finishes with the wall clock (up to 24 h) and a huge load. Let the user edit the duration when it is over ~3 h, and offer to discard a stale session from an earlier day.
- [ ] **Reads out of Server Actions:** exercise search and swap options are actions, so they queue behind set saves and can't be aborted. Move them to GET route handlers (or ship the 1,326-name index to the client and search locally).
- [ ] **Fewer round trips per tap:** one SQL function for the per-exercise history (instead of one query per exercise), one for swap options (narrow columns, counts in SQL), and cache signed thumbnail URLs for most of their 2-hour life so thumbnails aren't re-downloaded after every refresh.
- [ ] **Split the large client components:** `timed-session.tsx` (ring, round bar, controls, a run hook; only the ticking display should re-render 5×/s) and `gym-session.tsx` (header, sets table).
- [x] **Generator writes a new migration** for future data changes instead of overwriting `…0002_exercises_data.sql` (take an `--out` argument or refuse to overwrite).

## Planning follow-ups (Phase 2b)

- [ ] **Coach text on the swap verdict** (Phase 4): fill `CoachNoteSlot` from the swap verdict data; "CHECK PLAN" becomes "CHECK WITH COACH".
- [ ] **Ask coach to plan** and the **weekly review banner** on the calendar (Phase 4).
- [ ] **Month tiles for protein and weight** once food logging (Phase 3) and weigh-ins exist.
- [ ] **Edit a single planned day** (type, minutes, note) without going through a swap.
- [ ] **Habits on Monday:** ticking yesterday only works when yesterday is in this week's grid; add a way to tick last Sunday.
- [ ] **Typed planning queries** (code review M5): drop the `as unknown as` casts in `lib/planning/queries.ts` and `today.ts` now that `database.types.ts` covers the tables, and parse enum-like columns (`type`, `status`, `source`, `lighten_family`) with guards instead of casts.
- [ ] **Verdict page speed** (perf M1): one history query for all of a routine's exercises instead of one per exercise; load the routine alongside the week.
- [ ] **Month page speed** (perf M2): plan only the visible weeks once, and read habits for the month only, not 400 days.
- [ ] **Smaller perf items** (perf L1, L3–L6): template-page round trips, FK indexes on `routine_id` columns, writes during GET renders (ensurePlan), `regenerateFromToday` round trips, `getFinishedRange` payload.
- [ ] **Missed prompt:** hide "Move to today" when today is already trained or holds a moved session (the action already refuses it with a message), and add a "Back" from the log form.
- [ ] **Rule test gaps** (code review): swapVerdict (rest → session, `load = 0`, done + fixable conflict, over 115 %), weeklyProgress (zero family targets, two sessions on one day), missedDay (Sunday→Monday), plannedRowsForWeek (rest day with a routine), `nextRestDay` (move it to `lib/rules/planning`).
- [ ] **`logMissed` start time:** the session gets `started_at = now()` while `date` is the missed day.
