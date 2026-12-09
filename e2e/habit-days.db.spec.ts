import { expect, type Page, test } from "@playwright/test";

import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// "Seeded walk" (do) and "Seeded no sugar" (avoid) started 20 days ago (e2e_seed.sql),
// with no logs. Each test puts back every day it changes.

// Serial: the Today test and the walk test both change "Seeded walk".
test.describe.configure({ mode: "serial" });

const WALK = "Seeded walk";
const NO_SUGAR = "Seeded no sugar";

/** Waits for the Server Action (a POST) a click starts. */
async function clickAndSave(page: Page, click: () => Promise<void>) {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    click(),
  ]);
}

function streakTile(page: Page, term: string) {
  return visible(page.locator(`dt:text-is("${term}") + dd`));
}

test("tick and untick yesterday on a habit's page, with Undo", async ({
  page,
}) => {
  await page.goto("/habits");
  await page.getByRole("link", { name: WALK, exact: true }).click();
  await expect(page).toHaveURL(/\/habits\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: WALK })).toBeVisible();

  // The last 7 days are buttons; yesterday is the 6th.
  const days = page.getByRole("button", {
    name: new RegExp(`^${WALK} done, `),
  });
  await expect(days).toHaveCount(7);
  const yesterday = days.nth(5);
  await expect(yesterday).toHaveAttribute("aria-pressed", "false");
  await expect(streakTile(page, "CURRENT STREAK")).toHaveText("0 days");

  await clickAndSave(page, () => yesterday.click());
  await expect(yesterday).toHaveAttribute("aria-pressed", "true");
  await expect(streakTile(page, "CURRENT STREAK")).toHaveText("1 day");
  await expect(streakTile(page, "LONGEST")).toHaveText("1 day");

  // Unticking offers Undo.
  await clickAndSave(page, () => yesterday.click());
  await expect(yesterday).toHaveAttribute("aria-pressed", "false");
  const toast = page
    .getByRole("status")
    .filter({ hasText: `Unticked: ${WALK}` });
  await expect(toast).toBeVisible();
  await clickAndSave(page, () =>
    toast.getByRole("button", { name: "Undo" }).click(),
  );
  await expect(yesterday).toHaveAttribute("aria-pressed", "true");
  await expect(streakTile(page, "CURRENT STREAK")).toHaveText("1 day");

  // Put it back.
  await clickAndSave(page, () => yesterday.click());
  await expect(yesterday).toHaveAttribute("aria-pressed", "false");
  await expect(streakTile(page, "CURRENT STREAK")).toHaveText("0 days");
});

test("mark and clear a slip on an avoid habit's past day", async ({ page }) => {
  await page.goto("/habits");
  await page.getByRole("link", { name: `Avoid · ${NO_SUGAR}` }).click();
  await expect(page.getByRole("heading", { name: NO_SUGAR })).toBeVisible();
  // Clean from the start, 20 days ago, through today.
  await expect(streakTile(page, "CLEAN NOW")).toHaveText("21 days");

  const days = page.getByRole("button", {
    name: new RegExp(`^Slip: ${NO_SUGAR}, `),
  });
  await expect(days).toHaveCount(7);
  const yesterday = days.nth(5);

  await clickAndSave(page, () => yesterday.click());
  await expect(yesterday).toHaveAttribute("aria-pressed", "true");
  await expect(streakTile(page, "CLEAN NOW")).toHaveText("1 day");
  await expect(streakTile(page, "LONGEST")).toHaveText("19 days");

  // Marking a slip offers Undo, which clears it again.
  const toast = page
    .getByRole("status")
    .filter({ hasText: `Slip marked: ${NO_SUGAR}` });
  await clickAndSave(page, () =>
    toast.getByRole("button", { name: "Undo" }).click(),
  );
  await expect(yesterday).toHaveAttribute("aria-pressed", "false");
  await expect(streakTile(page, "CLEAN NOW")).toHaveText("21 days");
});

test("the heatmap shows one habit's days when its chip is picked", async ({
  page,
}) => {
  await page.goto("/habits");
  const heatmap = page.getByRole("region", { name: "LAST 5 WEEKS" });
  await expect(
    visible(heatmap.getByText("Brighter = more habits done that day")),
  ).toBeVisible();

  await visible(heatmap.getByText(WALK, { exact: true })).click();
  await expect(heatmap.getByRole("list", { name: WALK })).toBeVisible();
  await expect(
    visible(heatmap.getByText("Missed", { exact: true })),
  ).toBeVisible();

  await visible(heatmap.getByText("All", { exact: true })).click();
  await expect(
    visible(heatmap.getByText("Brighter = more habits done that day")),
  ).toBeVisible();
});

test("today's square in the week row on Today ticks the habit", async ({
  page,
}) => {
  const weekday = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    timeZone: "UTC",
  });
  await page.goto("/");
  const today = page.getByRole("button", { name: `${WALK} done, ${weekday}` });
  await expect(today).toHaveAttribute("aria-pressed", "false");

  await clickAndSave(page, () => today.click());
  await expect(today).toHaveAttribute("aria-pressed", "true");

  // Put it back (and the untick offers Undo).
  await clickAndSave(page, () => today.click());
  await expect(today).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByRole("status").filter({ hasText: `Unticked: ${WALK}` }),
  ).toBeVisible();
});
