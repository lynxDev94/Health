import { type Page, expect, test } from "@playwright/test";

import { deleteFollowAlongSessions } from "./db-cleanup";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// The seed gives the test user an active program with a session on every weekday
// (supabase/tests/e2e_seed.sql). The profile's time zone is UTC.
// CI retries once, so every step tolerates what a failed first attempt left behind.
test.describe.configure({ mode: "serial" });

const SEEDED_PLAN: Record<number, string> = {
  1: "Push day · gym",
  2: "Shadowboxing · 35 min",
  3: "Pull + legs · gym",
  4: "Mobility · 20 min",
  5: "Push day · gym",
  6: "Kettlebell · 30 min",
  7: "YouTube workout · 30 min",
};
const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function todayUtc() {
  const now = new Date();
  return {
    iso: now.toISOString().slice(0, 10),
    weekday: now.getUTCDay() === 0 ? 7 : now.getUTCDay(),
    name: WEEKDAY_NAMES[now.getUTCDay()]!,
  };
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A retry can find the previous attempt's session still open: discard it first. */
async function discardActiveSession(page: Page) {
  await page.goto("/train");
  const resume = page.getByRole("link", { name: "Resume workout" });
  // Wait for Train to show either an open workout or the start tiles: isVisible()
  // doesn't wait, and a slow render would skip the discard.
  await expect(
    resume.or(page.getByRole("link", { name: /^Follow-along/ })).first(),
  ).toBeVisible();
  if (!(await resume.isVisible())) return;
  await resume.click();
  await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);
  page.once("dialog", (dialog) => void dialog.accept());
  const finish = page.getByRole("button", { name: "Finish", exact: true });
  const discard = page.getByRole("button", { name: "Discard workout" });
  // isVisible() doesn't wait: let the session screen render first.
  await expect(finish.or(discard)).toBeVisible();
  if (await finish.isVisible()) {
    // A set-logged session discards from the finish sheet...
    await finish.click();
    await page
      .getByRole("dialog", { name: "Finish workout" })
      .getByRole("button", { name: "Discard workout" })
      .click();
  } else {
    // ...a timer session that hasn't started, from its setup screen.
    await discard.click();
  }
  await expect(page).toHaveURL(/\/train$/);
}

/** Swaps today for `option` and applies it, whatever the verdict. */
async function swapToday(page: Page, option: RegExp, minutes: string) {
  const today = todayUtc();
  await page.goto("/calendar");
  await page.getByRole("link", { name: `Swap ${today.name}` }).click();
  await expect(page).toHaveURL(new RegExp(`/calendar/swap/${today.iso}$`));

  await page.getByRole("button", { name: minutes }).click();
  const row = page
    .getByRole("group", { name: "INSTEAD, DO" })
    .locator(":scope > ul > li")
    .filter({ hasText: option })
    .first();
  // The verdict shows before choosing, with a one-line reason.
  await expect(row).toContainText(
    /Looks good|OK with one change|Not recommended/,
  );
  await row.locator("label").click();
  // "Swap anyway" for a bad verdict, "Swap only" with a change, "APPLY SWAP" otherwise.
  await row
    .getByRole("button", { name: /^(APPLY SWAP|Swap only.*|Swap anyway)$/ })
    .click();
  await expect(page).toHaveURL(/\/calendar\?week=/);
}

test("swap today's planned session for shadowboxing", async ({ page }) => {
  await discardActiveSession(page);
  const today = todayUtc();

  // The calendar shows today's seeded plan (or the first attempt's swap).
  await page.goto("/calendar");
  // Inside the visible "Days" list: the streamed page can leave a hidden copy.
  const todayRow = page
    .getByRole("list", { name: "Days" })
    .locator('li[aria-current="date"]');
  await expect(todayRow).toContainText(
    new RegExp(
      `${escapeRegExp(SEEDED_PLAN[today.weekday]!)}|Shadowboxing · 35 min`,
    ),
  );

  await swapToday(page, /^Shadowboxing/, "35 min");

  // The week shows the swap in place of the old plan.
  await expect(todayRow).toContainText("Shadowboxing · 35 min");
  await expect(todayRow).toContainText("Swapped");

  // The month view marks today as planned.
  await page.goto("/calendar/month");
  await expect(
    page.getByRole("link", { name: /, today, planned$/ }),
  ).toBeVisible();

  // Today's card shows the swapped session, and Start opens it.
  await page.goto("/");
  const card = page.getByRole("region", { name: "Today's session" });
  await expect(card.getByText("Today · Shadowboxing · 35 min")).toBeVisible();
  await card.getByRole("button", { name: "Start workout" }).click();
  await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Discard workout" }).click();
  await expect(page).toHaveURL(/\/train$/);
});

test("try a follow-along, discard it, log another: the planned day is done once", async ({
  page,
}) => {
  await discardActiveSession(page);
  // A retry starts clean: a finished follow-along today would block the swap.
  await deleteFollowAlongSessions();
  await page.route(
    /^https:\/\/(www\.youtube\.com|www\.youtube-nocookie\.com|i\.ytimg\.com)\//,
    (route) => route.abort(),
  );

  try {
    await swapToday(page, /^Follow-along/, "20 min");
    const todayRow = page
      .getByRole("list", { name: "Days" })
      .locator('li[aria-current="date"]');
    await expect(todayRow).toContainText("Follow-along · 20 min");

    // No video was chosen: Start opens the library at that length.
    await page.goto("/");
    const card = page.getByRole("region", { name: "Today's session" });
    await expect(card.getByText("Today · Follow-along · 20 min")).toBeVisible();
    await card.getByRole("button", { name: "Start workout" }).click();
    await expect(page).toHaveURL(/\/train\/follow-along\?length=medium$/);

    // Video A: opening it starts no workout, and Discard leaves nothing behind.
    await page.getByRole("link", { name: /20 Min Rest Day Mobility/ }).click();
    await expect(page).toHaveURL(/\/train\/follow-along\/[\w-]{11}$/);
    await expect(
      page.getByRole("heading", { name: /20 Min Rest Day Mobility/ }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Discard" }).click();
    await expect(page).toHaveURL(/\/train$/);
    await expect(page.getByRole("heading", { name: "TRAIN" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Resume workout" }),
    ).toHaveCount(0);

    // The day is still planned: video B, logged with Done.
    await page.goto("/");
    await expect(card.getByText("Today · Follow-along · 20 min")).toBeVisible();
    await card.getByRole("button", { name: "Start workout" }).click();
    await expect(page).toHaveURL(/\/train\/follow-along\?length=medium$/);
    await page.getByRole("link", { name: /Yoga For Lower Back Pain/ }).click();
    await expect(page).toHaveURL(/\/train\/follow-along\/[\w-]{11}$/);
    await page.getByRole("button", { name: "DONE" }).click();
    await expect(
      page.getByText("How long did you follow along?"),
    ).toBeVisible();
    await expect(page.getByLabel("Duration (minutes)")).toHaveValue("16");
    await page.getByRole("button", { name: "5 of 10" }).click();
    await page.getByRole("button", { name: "SAVE WORKOUT" }).click();
    await expect(page).toHaveURL(/\/$/);

    // Done once: one follow-along, no workout left open.
    await expect(card.getByText("Today · done · 16 min")).toBeVisible();
    await expect(card.getByText("Follow-along", { exact: true })).toBeVisible();
    await page.goto("/train");
    await expect(page.getByRole("heading", { name: "TRAIN" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Resume workout" }),
    ).toHaveCount(0);
  } finally {
    // Today must stay swappable for the routine test below, even after a failure.
    await deleteFollowAlongSessions();
  }
});

test("a routine pre-fills its target weight from the last session", async ({
  page,
}) => {
  await discardActiveSession(page);
  const name = "E2E bench";

  // A routine with the bench press (a retry reuses the first attempt's).
  await page.goto("/train/routines");
  const existing = page.getByRole("link", { name: new RegExp(`^${name}`) });
  if (await existing.isVisible()) {
    await existing.click();
  } else {
    const form = page.getByRole("form", { name: "New routine" });
    await form.getByLabel("Routine name").fill(name);
    await form.getByRole("button", { name: "Create routine" }).click();
  }
  await expect(page).toHaveURL(/\/train\/routines\/[0-9a-f-]{36}$/);
  // The editor's own button, so the page has rendered before isVisible() below.
  await expect(
    page.getByRole("button", { name: "Add exercise" }),
  ).toBeVisible();
  const bench = page.getByText("barbell bench press");
  if (!(await bench.isVisible())) {
    await page.getByRole("button", { name: "Add exercise" }).click();
    await page
      .getByRole("searchbox", { name: "Search exercises" })
      .fill("barbell bench press");
    await page
      .getByRole("list", { name: "Search results" })
      .getByRole("button")
      .filter({ hasText: /^barbell bench press/ })
      .first()
      .click();
    await expect(bench).toBeVisible();
  }

  // Plan it for today, start it from Today and log 60 kg × 8, unless a first
  // attempt already finished it (today can't be swapped once trained).
  await page.goto("/");
  const card = page.getByRole("region", { name: "Today's session" });
  await expect(card).toBeVisible();
  if (!(await card.getByText(/^Today · done/).isVisible())) {
    await swapToday(page, new RegExp(`^${name}`), "45 min");
    await page.goto("/");
    await card.getByRole("button", { name: "Start workout" }).click();
    await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);
    await expect(
      page.getByRole("heading", { level: 2, name: "barbell bench press" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "+ Add set" }).click();
    await page.getByLabel("Set 1 weight in kg").fill("60");
    await page.getByLabel("Set 1 reps").fill("8");
    await page.getByRole("button", { name: "Complete set 1" }).click();
    await expect(
      page.getByRole("button", {
        name: "Set 1 of barbell bench press done. Undo",
      }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Finish", exact: true }).click();
    const finishSheet = page.getByRole("dialog", { name: "Finish workout" });
    await finishSheet.getByRole("button", { name: "7 of 10" }).click();
    await finishSheet.getByRole("button", { name: "FINISH WORKOUT" }).click();
    await expect(page).toHaveURL(/\/$/);
  }

  // Repeat it: progression asks for +2.5 kg, and the new set starts there.
  await page.goto("/train");
  await page
    .getByRole("region", { name: "RECENT" })
    .getByRole("listitem")
    .first()
    .getByRole("button", { name: /^More for/ })
    .click();
  await page.getByRole("button", { name: "Repeat this session" }).click();
  await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "+ Add set" }).click();
  await expect(page.getByLabel("Set 1 weight in kg")).toHaveValue("62.5");

  await discardActiveSession(page);
});
