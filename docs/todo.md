# To do

- [ ] **Settings page** (design 13): log out, theme switcher (accent preset and light/dark/system, saved in `profiles.theme` / `profiles.color_mode`).
- [ ] **Desktop login layout:** the login and no-access screens are phone-only today; give them a proper wide-screen layout.
- [ ] **`Date.now()` prerender check:** production logs show "Next.js encountered the unstable value `Date.now()` while prerendering" on `/`, coming from Supabase session loading. Find out whether it affects rendering and move the read behind a dynamic boundary if needed.
- [ ] **Step sync from iPhone and Android:** fill the steps amount habit automatically from Apple Health / Google Health Connect instead of tapping "+".
