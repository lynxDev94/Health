# Design

Chosen direction: **Bold sporty** (dark, orange accent, condensed headings). Mobile-first, 390×844 phone frame.

Source of truth for each screen is the `.dc.html` file in this folder. They are HTML exports from the Claude design canvas; read them for layout, colors, spacing and copy (they reference a `support.js` runtime, so they won't render standalone).

## Screens

| # | Screen | File | Status |
|---|--------|------|--------|
| 1 | Today | `01-today.dc.html` | Done |
| 2 | Add food | `02-add-food.dc.html` | Done |
| 3 | Food confirm | `03-food-confirm.dc.html` | Done |
| 4 | Workout session (gym, swap sheet, timed) | `04a-workout-gym.dc.html`, `04b-workout-swap.dc.html`, `04c-workout-timed.dc.html` | Done |
| 5 | Habits (list, new habit) | `05a-habits.dc.html`, `05b-habit-new.dc.html` | Done |
| 6 | Calendar (week / month) | `06a-calendar-week.dc.html`, `06b-calendar-month.dc.html` | Done |
| 7 | Swap day (choose, coach verdict) | `07a-swap-day.dc.html`, `07b-swap-verdict.dc.html` | Done |
| 8 | Trainer chat | `08-coach-chat.dc.html` | Done |
| 9 | Exercise detail | `09-exercise-detail.dc.html` | Done |
| 10 | Weekly review | `10-weekly-review.dc.html` | Done |
| 11 | Login + no access | `11a-login.dc.html`, `11b-no-access.dc.html` | Done |
| 12 | Onboarding (about you, goal, training, look + targets) | `12a`–`12d-onboarding-*.dc.html` | Done |
| 13 | Profile / settings | `13-settings.dc.html` | Done |
| 14 | Body & goals (weekly weigh-ins, goal profile) | `14-body-goals.dc.html` | Done |

`explorations/` holds the rejected Today directions (A: rings dark, B: clean bars light) for reference only.

## Design tokens (Bold sporty, default theme)

| Token | Value | Use |
|-------|-------|-----|
| background | `#111214` | App background |
| surface | `#17181B` | Bars, cards on dark |
| surface-muted | `#1E2023` | Empty habit cells |
| track | `#2A2C30` | Progress bar track |
| border | `#26282C` | Dividers |
| foreground | `#F5F3EF` | Primary text |
| muted-foreground | `#A3A6AB` | Secondary text |
| accent | `#FF7A2E` | Primary actions, highlights (theme-switchable) |
| accent-foreground | `#111214` | Text on accent |

Alternative accent presets: `#C6F25B` (lime), `#FFD23F` (yellow), `#7CC4FF` (blue).

- Fonts: **Barlow Condensed** 700–800 for headings and big numbers (uppercase), **Inter** 400–600 for body.
- Radius: 22px large cards, 16px buttons and inputs, 8px small cells.
- Touch targets at least 44px.

## Rules for implementation

- Use theme tokens only (CSS variables via shadcn/Tailwind), never hardcoded colors.
- Icons: inline stroke SVG (or lucide-react), no emoji.
