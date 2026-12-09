import { type Page, expect, test } from "@playwright/test";

import { discardActiveSession } from "./active-session";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.

/** Today → Train (main nav) → the Shadowboxing tile: its draft screen. */
async function openShadowboxingFromToday(page: Page) {
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Train" })
    .click();
  await expect(page).toHaveURL(/\/train$/);
  await page
    .getByRole("region", { name: "START A WORKOUT" })
    .getByRole("link", { name: /^Shadowboxing/ })
    .click();
  await expect(page).toHaveURL(/\/train\/new\/boxing$/);
  await expect(page.getByRole("button", { name: "START" })).toBeVisible();
}

test("a session screen is a draft until Start", async ({ page }) => {
  await discardActiveSession(page);
  const card = page.getByRole("region", { name: "Today's session" });
  const resume = card.getByRole("link", { name: "Resume workout" });

  // Open Shadowboxing and go back: nothing was saved, so nothing to resume.
  await page.goto("/");
  await expect(card).toBeVisible();
  await openShadowboxingFromToday(page);
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(card).toBeVisible();
  await expect(resume).toHaveCount(0);

  try {
    // Open it again and Start: now Today offers to resume it.
    await openShadowboxingFromToday(page);
    await page.getByRole("button", { name: "START" }).click();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await page.getByRole("link", { name: "Minimise workout" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(resume).toBeVisible();

    // Resume picks the running timer up.
    await resume.click();
    await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  } finally {
    await discardActiveSession(page);
  }
});

test("after a session ends, its screen opens again as a fresh draft", async ({
  page,
}) => {
  await discardActiveSession(page);
  await page.goto("/");
  await openShadowboxingFromToday(page);
  await page.getByRole("button", { name: "START" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();

  // Discard it from the same (draft URL) screen: back on Train.
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Finish early" }).click();
  await page.getByRole("button", { name: "Discard workout" }).click();
  await expect(page).toHaveURL(/\/train$/);

  // Next keeps that screen for Back; opened again, it is a new draft, not the old one.
  await page
    .getByRole("region", { name: "START A WORKOUT" })
    .getByRole("link", { name: /^Shadowboxing/ })
    .click();
  await expect(page).toHaveURL(/\/train\/new\/boxing$/);
  await expect(page.getByRole("button", { name: "START" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back" })).toBeVisible();
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page
      .getByRole("region", { name: "Today's session" })
      .getByRole("link", { name: "Resume workout" }),
  ).toHaveCount(0);
});
