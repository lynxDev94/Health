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

## Life (GTD) screens

Second space next to Health, same tokens and components. Chosen options: **1B** (title menu switch), **2B** (Focus as top 3), **3A** (Lists hub).

| # | Screen | File | Status |
|---|--------|------|--------|
| 15 | Space switch: tap "HEALTH ▾" / "LIFE ▾" title to switch spaces (more spaces like Budget can be added later) | `15-life-switch.dc.html` | Done |
| 16 | Focus: top 3 cards + also starred; "Pick today's 3" sheet | `16a-life-focus.dc.html`, `16b-life-pick-top3.dc.html` | Done |
| 17 | Lists: hub tiles (Inbox, Next, Waiting, Scheduled, Someday, Notes) + tags; Next (filter button "All tags ▾", group by Project / Tag, show completed, undo toast); Waiting; Scheduled; Someday; Notes | `17a`–`17f-life-*.dc.html` | Done |
| 18 | Projects list + project detail | `18a-life-projects.dc.html`, `18b-life-project-detail.dc.html` | Done |
| 19 | Capture sheet (the + button), inbox processing one by one, task detail sheet | `19a`–`19c-life-*.dc.html` | Done |
| 20 | Weekly review (guided 7 steps) | `20-life-weekly-review.dc.html` | Done |
| 21 | Project areas: area tiles (tap to filter, tap again for all) + "New area" tile + Edit link; New area sheet (name + colour); Edit areas (drag to reorder, rename, recolour, delete → projects go to "No area") | `21a-life-areas.dc.html`, `21b-life-area-new.dc.html`, `21c-life-areas-edit.dc.html` | Done |
| 22 | Money Home: "€ LEFT" hero + spent bar + safe per day; category tiles (rings only when a limit exists; "≈ usual" before limits) with "Set limits" suggestion after 3 paydays; Bills, Goals, Net worth cards (later batches). Where it went: compact donut + facts, bars vs limit and ▲/▼ vs 3-period average, tapped category's trend, "Worth knowing" (computed in code, no AI) | `22a-money-home.dc.html` (full-length), `22b-money-home-before-limits.dc.html`, `22c-money-where-it-went.dc.html` (full-length) | Batch 1 done: hero, safe per day, tiles, Set limits card (22a top, 22b). Batch 2 done: Bills card, Where it went (22c). Batch 3 done: Goals and Net worth cards (Accounts screen not drawn: a list with a balance sheet) |
| 23 | Money flows: add expense (note remembers category, category optional → Other); Salary arrived (starts period, savings split across goals, planned = salary − savings); set limits from history; Categories (reorder, rename, recolour, limit, delete); delete category → move its expenses | `23a`–`23e-money-*.dc.html` | Done (batch 1); the goals split in Salary arrived in batch 3 |
| 24 | Money: History (search, category chips, grouped by day); New bill (creates the repeating Life task; amount asked on tick); Goals tab; New goal (target, optional date, monthly need, share of payday savings) | `24a`–`24d-money-*.dc.html` | History (24a) done in batch 1, Bills chip and New bill (24b) in batch 2, Goals (24c) and New goal (24d) in batch 3 |
| 25 | Plan (partner's space, pink accent): Home = today's items + month grid with days filled in their item colour + upcoming; Day view with hours (all-day row, now line, tap an empty hour to add); Add item (date, from/to, all day, repeat, 8 colours, optional reminder); Settings: my spaces on/off, open the app in, my colour | `25a-plan-home.dc.html`, `25b-plan-day.dc.html`, `25c-plan-add.dc.html`, `25d-plan-settings.dc.html` | Batch 1 done (without reminders; Calendar = the month grid full-screen; "Show more" expands Upcoming in place) |

Life bottom bar: **Focus · Lists · (+) Capture · Projects · Review**. Money bottom bar: **Home · History · (+) Add · Charts · Goals**. Plan bottom bar: **Today · Calendar · (+) Add · Day · Coach**. Health keeps its own bottom bar.
Money first-time setup (usual salary, savings, payday, starter categories) is not drawn: a full screen in the style of 23b.
Not drawn (build from the patterns above): note editor, search, tag management, Siri/Shortcut token in Settings, empty states, tablet/desktop (use the existing sidebar layout with a Life section).
Task data shown in the designs is placeholder content.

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
