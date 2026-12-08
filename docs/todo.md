# To do

- [ ] **Settings page** (design 13): log out, theme switcher (accent preset and light/dark/system, saved in `profiles.theme` / `profiles.color_mode`).
- [ ] **Desktop login layout:** the login and no-access screens are phone-only today; give them a proper wide-screen layout.
- [ ] **`Date.now()` prerender check:** production logs show "Next.js encountered the unstable value `Date.now()` while prerendering" on `/`, coming from Supabase session loading. Find out whether it affects rendering and move the read behind a dynamic boundary if needed.
- [ ] **Step sync from iPhone and Android:** fill the steps amount habit automatically from Apple Health / Google Health Connect instead of tapping "+".

## Workouts follow-ups (Phase 2a review, Medium)

- [ ] **Keep timer state across navigation:** the interval timer, stopwatch and rest timer live in client state; "Minimise", a reload or opening exercise info resets them. Persist `{startedAt, pausedMs, pausedAt}` and the config in `sessionStorage` per session id.
- [ ] **Forgotten gym session:** a session left open overnight finishes with the wall clock (up to 24 h) and a huge load. Let the user edit the duration when it is over ~3 h, and offer to discard a stale session from an earlier day.
- [ ] **Reads out of Server Actions:** exercise search and swap options are actions, so they queue behind set saves and can't be aborted. Move them to GET route handlers (or ship the 1,326-name index to the client and search locally).
- [ ] **Fewer round trips per tap:** one SQL function for the per-exercise history (instead of one query per exercise), one for swap options (narrow columns, counts in SQL), and cache signed thumbnail URLs for most of their 2-hour life so thumbnails aren't re-downloaded after every refresh.
- [ ] **Split the large client components:** `timed-session.tsx` (ring, round bar, controls, a run hook; only the ticking display should re-render 5×/s) and `gym-session.tsx` (header, sets table).
- [ ] **Generator writes a new migration** for future data changes instead of overwriting `…0002_exercises_data.sql` (take an `--out` argument or refuse to overwrite).
