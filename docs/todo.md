# To do

- [x] **Settings page** (design 13): log out, a link to Body & goals (today only the Today header avatar leads there), theme switcher (accent preset and light/dark/system, saved in `profiles.theme` / `profiles.color_mode`).
- [x] **Desktop login layout:** the login and no-access screens are phone-only today; give them a proper wide-screen layout.
- [x] **`Date.now()` prerender check:** production logs show "Next.js encountered the unstable value `Date.now()` while prerendering" on `/`, coming from Supabase session loading. Find out whether it affects rendering and move the read behind a dynamic boundary if needed.
- [ ] **Log out of all devices** (security review L3): Log out ends only this device's session; add a second button that signs out everywhere (lost phone).
- [ ] **Settings rows from design 13 not built yet:** Reminders (weigh-in day, habits time), Shared with (partner), Export my data (CSV), Coach knowledge (Phase 4 RAG documents).
- [ ] **Email code sign-in for the Home Screen app** (only if needed): if Google sign-in from the iOS Home Screen app keeps landing in a separate window, add Supabase email one-time codes typed into the app (needs the email template to show `{{ .Token }}` and SMTP), still behind the allowlist.
- [ ] **Step sync from iPhone and Android:** fill the steps amount habit automatically from Apple Health / Google Health Connect instead of tapping "+".

## Workouts follow-ups (Phase 2a review, Medium)

- [x] **Keep timer state across navigation:** the interval timer, stopwatch and rest timer live in client state; "Minimise", a reload or opening exercise info resets them. Persist `{startedAt, pausedMs, pausedAt}` and the config in `sessionStorage` per session id.
- [x] **Forgotten gym session:** a session left open overnight finishes with the wall clock (up to 24 h) and a huge load. Let the user edit the duration when it is over ~3 h, and offer to discard a stale session from an earlier day.
- [ ] **Reads out of Server Actions:** exercise search and swap options are actions, so they queue behind set saves and can't be aborted. Move them to GET route handlers (or ship the 1,326-name index to the client and search locally).
- [ ] **Fewer round trips per tap:** one SQL function for the per-exercise history (instead of one query per exercise), one for swap options (narrow columns, counts in SQL), and cache signed thumbnail URLs for most of their 2-hour life so thumbnails aren't re-downloaded after every refresh.
- [ ] **Split the large client components:** `timed-session.tsx` (ring, round bar, controls, a run hook; only the ticking display should re-render 5×/s) and `gym-session.tsx` (header, sets table).
- [x] **Generator writes a new migration** for future data changes instead of overwriting `…0002_exercises_data.sql` (take an `--out` argument or refuse to overwrite).

## Planning follow-ups (Phase 2b)

- [ ] **Coach text on the swap** (Phase 4): the plan-check screen is gone (UI polish, 2026-12-08); add the coach note inside the opened swap option, from the same verdict data.
- [ ] **Fill the weekly template from the training days:** onboarding sets targets only, so Today asks the user to "Set up your week"; a suggested template (e.g. 5 days → 3 strength, 2 conditioning) would save that step.
- [ ] **Ask coach to plan** and the **weekly review banner** on the calendar (Phase 4).
- [ ] **Coach builds boxing sessions** (Phase 4) from `lib/rules/boxing` (combo ids only, validated like exercise ids); store the boxing level on the profile then, instead of the device.
- [ ] **Follow-along: boxing videos** — add the kind, and count a follow-along by its video's kind (boxing = conditioning) instead of always mobility.
- [ ] **Merge the YouTube type into follow-along** (a pasted link becomes an own video); migrate old `youtube` sessions' links.
- [ ] **E2E for planning a follow-along video in the template** (the template form's video picker is covered by unit-tested rules only).
- [ ] **Template form: reset title and minutes when a day's type family changes** (code review, Low): switching a day away from follow-along clears the video but keeps its title and minutes; switching gym → follow-along keeps "Push".
- [ ] **Follow-along test gaps** (code review): the server-side cap (`cappedToVideo` with `activeSeconds` over the video length), `startFollowAlong` linking to a planned follow-along day (and not linking a second video), the template video picker with `saveTemplate`'s video check, and the under-a-minute manual path with a working player.
- [ ] **Video cards as Server Components** (performance review M2): render `VideoCard` on the server with small client buttons (start, remove), so the library ships less JS; eager-load the first two thumbnails and preconnect to `i.ytimg.com`. Paginate if the list grows.
- [ ] **Throttle own-video lookups** (security review, Low): `addUserVideo` calls YouTube oEmbed on every attempt; add a per-user limit (e.g. 20 lookups an hour) so the server can't be used to hammer YouTube.
- [ ] **Month tiles for protein and weight:** food logging and weigh-ins exist now (Phase 3a); add them to the month view.
- [ ] **Edit a single planned day** (type, minutes, note) without going through a swap.
- [ ] **Habits on Monday:** ticking yesterday only works when yesterday is in this week's grid; add a way to tick last Sunday.
- [ ] **Typed planning queries** (code review M5): drop the `as unknown as` casts in `lib/planning/queries.ts` and `today.ts` now that `database.types.ts` covers the tables, and parse enum-like columns (`type`, `status`, `source`, `lighten_family`) with guards instead of casts.
- [ ] **Verdict page speed** (perf M1): one history query for all of a routine's exercises instead of one per exercise; load the routine alongside the week.
- [ ] **Month page speed** (perf M2): plan only the visible weeks once, and read habits for the month only, not 400 days.
- [ ] **Smaller perf items** (perf L1, L3–L6): template-page round trips, FK indexes on `routine_id` columns, writes during GET renders (ensurePlan), `regenerateFromToday` round trips, `getFinishedRange` payload.
- [ ] **Rule test gaps** (code review): swapVerdict (rest → session, `load = 0`, done + fixable conflict, over 115 %), weeklyProgress (zero family targets, two sessions on one day), missedDay (Sunday→Monday), plannedRowsForWeek (rest day with a routine), `nextRestDay` (move it to `lib/rules/planning`).
- [ ] **`logMissed` start time:** the session gets `started_at = now()` while `date` is the missed day.

## Food and body follow-ups (Phase 3a review)

- [ ] **Split the large components** (code review M6): `MealEditor` (totals header, add-item button, save-as-meal block, save footer) and `BodyPage` (weight, weigh-ins, goals and history sections; move the target-line maths into `lib/body`).
- [ ] **Confirm screen streams the barcode lookup** (perf M3): render the header at once and the editor in Suspense, so a slow Open Food Facts answer (up to 5 s) doesn't blank the page; consider a 3 s timeout.
- [ ] **Optimistic intake strip** (perf H1 rest): after a one-tap saved meal, lower "kcal left" on Add food before the refresh arrives.
- [ ] **Per-day meal cap** (security L3): limit meals per user per day in the date-window trigger.
- [ ] **Fewer reads on Today** (perf L7, L9, L10): reuse the session's profile row for the goal fields, a SQL day-totals query instead of full meal rows, narrower revalidation than `revalidatePath("/", "layout")`.

## AI food scan follow-ups (Phase 3b)

- [x] **Estimate in the manual form, Describe above Manual** (2026-12-08): see decisions.md.
- [ ] **Tie a meal's source to its scan in the database** (security review L1): in a new migration, make `meals_scan_validate` also require `new.source in ('photo','label','text','manual')`.

- [ ] **Eval photos:** add 6 weighed meal photos to `evals/food_scan/images/` (mixed plate, nutrition label, bowl, breakfast, snack, packaged item) and fill in `expected` in `evals/food_scan/cases.json`; rerun the eval to set the v1 baseline.
- [ ] **Port `lib/rules` to Python** (CLAUDE.md, Phase 3): rule by rule, with the TypeScript tests as the spec.
- [ ] **Langfuse tracing** (Phase 4, with the coach); until then `food_scans` plus the JSON log line is the trace.
- [ ] **Validate `profiles.timezone`** (security review): it is free text; add a trigger checking it against `pg_timezone_names` in a new migration, so an invalid zone can't break date calculations.
- [ ] **Is prompt caching paying off?** Two users scanning hours apart mostly miss the 5-minute cache. After a few weeks: `select avg((cache_read_tokens > 0)::int) from food_scans`. Under ~20 %: drop `cache_control` (prompt v2) or keep it on purpose, and record the choice.
- [ ] **Pin GitHub Actions to commit SHAs** in `ci.yml` and `evals.yml` (the evals job holds `ANTHROPIC_API_KEY`), and set a spend limit on the CI key.
- [ ] **Faster resize on low-end phones:** decode large photos scaled down (`createImageBitmap` with `resizeWidth`/`resizeHeight`) or in a worker with `OffscreenCanvas`.
- [ ] **Compare estimate vs saved:** a query over `food_scans.result` and the linked `meals` to see how much users correct the AI (feeds future evals).

- Automated phone-layout guard: `toHaveScreenshot` baselines at 375 px for the main screens, with dates and generated names masked (the tablet/desktop branch was checked by a manual pixel diff against main).

## Plan follow-ups (Plan batch 1 review)

- Day view: its own loading placeholder (`app/(app)/plan/day/loading.tsx`, hours and an all-day row) instead of Plan Home's.
- An index for repeating items that started long ago (`plan_items (user_id) where deleted_at is null and repeat_kind <> 'none'`): today a month's load reads every live repeat by `user_id`. Fine at two users; add it with the next Plan migration.
- Space menu: the Plan line's wording ("N items today · next X time").
