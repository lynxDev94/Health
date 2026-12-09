import { type Page, expect, test } from "@playwright/test";

import { discardActiveSession, startEmptyGymSession } from "./active-session";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Serial: every test needs the user's one active-session slot.
test.describe.configure({ mode: "serial" });

function waitForAction(page: Page) {
  return page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
}

test("start a gym session from a routine", async ({ page }) => {
  await discardActiveSession(page);

  await page.goto("/train");
  await page.getByRole("button", { name: /^Gym/ }).click();
  const picker = page.getByRole("dialog", { name: "Gym" });
  await expect(
    picker.getByRole("button", { name: /^Empty session/ }),
  ).toBeVisible();
  // Today's plan may be one of the seed's routines: start one from the list itself.
  const routines = picker.getByRole("list", { name: "Your routines" });
  await expect(routines.getByRole("button").first()).toBeVisible();
  await routines.getByRole("button").first().click();

  await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);
  await expect(
    page.getByRole("button", { name: "Add exercise" }),
  ).toBeVisible();
  await expect(
    visible(page.getByText("Add your first exercise to start logging sets.")),
  ).toBeHidden();
  await discardActiveSession(page);
});

test("log a gym session with two sets and finish it", async ({ page }) => {
  await discardActiveSession(page);

  await page.goto("/train");
  await startEmptyGymSession(page);
  await expect(
    visible(page.getByText("Add your first exercise to start logging sets.")),
  ).toBeVisible();

  // Add the bench press by search.
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page
    .getByRole("searchbox", { name: "Search exercises" })
    .fill("barbell bench press");
  const results = page.getByRole("list", { name: "Search results" });
  await results
    .getByRole("button")
    .filter({ hasText: /^barbell bench press/ })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { level: 2, name: "barbell bench press" }),
  ).toBeVisible();

  // Set 1: 60 kg × 8.
  await Promise.all([
    waitForAction(page),
    page.getByRole("button", { name: "+ Add set" }).click(),
  ]);
  await visible(page.getByLabel("Set 1 weight in kg")).fill("60");
  await visible(page.getByLabel("Set 1 reps")).fill("8");
  await Promise.all([
    waitForAction(page),
    page.getByRole("button", { name: "Complete set 1" }).click(),
  ]);
  await expect(
    page.getByRole("button", {
      name: "Set 1 of barbell bench press done. Undo",
    }),
  ).toHaveAttribute("aria-pressed", "true");
  const restTimer = page.getByRole("region", { name: "Rest timer" });
  await expect(restTimer).toBeVisible();

  // The rest timer survives a reload (stored per session in the browser).
  await page.reload();
  await expect(restTimer).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Set 1 of barbell bench press done. Undo",
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(restTimer).toBeHidden();

  // Set 2 is pre-filled from set 1.
  await Promise.all([
    waitForAction(page),
    page.getByRole("button", { name: "+ Add set" }).click(),
  ]);
  await expect(visible(page.getByLabel("Set 2 weight in kg"))).toHaveValue(
    "60",
  );
  await expect(visible(page.getByLabel("Set 2 reps"))).toHaveValue("8");
  await page.getByRole("button", { name: "Complete set 2" }).click();
  await expect(
    page.getByRole("button", {
      name: "Set 2 of barbell bench press done. Undo",
    }),
  ).toHaveAttribute("aria-pressed", "true");

  // Finish with effort 7.
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  // Scoped to the sheet: the page has its own FINISH WORKOUT button behind it.
  const finishSheet = page.getByRole("dialog", { name: "Finish workout" });
  await finishSheet.getByRole("button", { name: "7 of 10" }).click();
  await finishSheet.getByRole("button", { name: "FINISH WORKOUT" }).click();

  await expect(page).toHaveURL(/\/$/);
  const card = page.getByRole("region", { name: "Today's session" });
  await expect(visible(card.getByText(/Today · done/))).toBeVisible();
  await expect(card.getByRole("heading", { name: "Gym" })).toBeVisible();
});

test("boxing setup plans round themes by level", async ({ page }) => {
  await discardActiveSession(page);

  await page.goto("/train");
  await page.getByRole("button", { name: /^Shadowboxing/ }).click();
  await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);

  // The timer setup plans a theme per round by level: a warm-up first, free mix last.
  const levels = page.getByRole("group", { name: "Boxing level" });
  await levels.getByRole("button", { name: "Intermediate" }).click();
  await expect(
    levels.getByRole("button", { name: "Intermediate" }),
  ).toHaveAttribute("aria-pressed", "true");
  const themes = page
    .getByRole("list", { name: "Round themes" })
    .getByRole("listitem");
  await expect(themes.first()).toContainText("1-2");
  await expect(themes.last()).toContainText("Free mix");
  await levels.getByRole("button", { name: "Beginner" }).click();
  await expect(themes.first()).toContainText("Jab only");

  await discardActiveSession(page);
});

test("log a boxing class without the timer", async ({ page }) => {
  await discardActiveSession(page);

  await page.goto("/train");
  await page.getByRole("button", { name: /^Shadowboxing/ }).click();
  await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);

  await page.getByRole("button", { name: "Log without timer" }).click();
  const form = page.getByRole("region", { name: "Log without timer" });
  await visible(form.getByLabel("Duration (minutes)")).fill("45");
  await form.getByRole("button", { name: "6 of 10" }).click();
  await expect(
    visible(form.getByText("Training load 270 (45 min × 6)")),
  ).toBeVisible();
  await form.getByRole("button", { name: "SAVE WORKOUT" }).click();

  await expect(page).toHaveURL(/\/$/);
  const card = page.getByRole("region", { name: "Today's session" });
  await expect(visible(card.getByText(/Today · done · \d+ min/))).toBeVisible();
  await expect(
    card.getByRole("heading", { name: /Shadowboxing/ }),
  ).toBeVisible();

  // The saved row has the typed duration (not the ~0 s since the session opened).
  await page.goto("/train");
  const latest = page
    .getByRole("region", { name: "RECENT" })
    .getByRole("listitem")
    .first();
  await expect(latest).toContainText("Shadowboxing");
  await expect(latest).toContainText("45 min · load 270");
});

test("move a finished session to another day", async ({ page }) => {
  await discardActiveSession(page);
  await page.goto("/train");
  await page.getByRole("button", { name: /^Shadowboxing/ }).click();
  await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Log without timer" }).click();
  const form = page.getByRole("region", { name: "Log without timer" });
  await visible(form.getByLabel("Duration (minutes)")).fill("30");
  await form.getByRole("button", { name: "5 of 10" }).click();
  await form.getByRole("button", { name: "SAVE WORKOUT" }).click();
  await expect(page).toHaveURL(/\/$/);

  // Well before this week, so the plan and missed-day specs don't see it.
  const to = new Date(Date.now() - 20 * 86_400_000);
  const label = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(to);

  // This test's session: 30 min at 5 of 10 (other specs log other loads today).
  await page.goto("/train");
  await page
    .getByRole("region", { name: "RECENT" })
    .getByRole("listitem")
    .filter({ hasText: "30 min · load 150" })
    .first()
    .getByRole("button", { name: /^More for Shadowboxing/ })
    .click();
  const sheet = page.getByRole("dialog");
  await visible(sheet.getByLabel("Change date", { exact: true })).fill(
    to.toISOString().slice(0, 10),
  );
  await sheet.getByRole("button", { name: "Move" }).click();
  await expect(sheet.getByRole("status")).toHaveText(`Moved to ${label}`);
});
