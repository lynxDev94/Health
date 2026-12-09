import { expect, test } from "@playwright/test";

import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// The e2e user is already onboarded (4 training days in the seed), so onboarding opened
// from Settings has Close, Back and Save. Nothing here changes a saved answer.

test("training setup from Settings: Close, Discard changes and Save return to Settings", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const main = page.getByRole("main");
  const days = main.getByRole("group", { name: "DAYS PER WEEK" });

  await page.goto("/settings");
  await page.getByRole("link", { name: /Training setup/ }).click();
  await expect(page).toHaveURL(/\/onboarding\/training/);
  await expect(main.getByRole("link", { name: "Back" })).toBeVisible();
  await expect(main.getByRole("button", { name: "SAVE" })).toBeVisible();
  await expect(main.getByRole("button", { name: "CONTINUE" })).toBeVisible();

  // Nothing changed: Close goes straight back.
  await main.getByRole("link", { name: "Close" }).click();
  await expect(page).toHaveURL(/\/settings$/);

  // A change: Close asks first.
  await page.getByRole("link", { name: /Training setup/ }).click();
  await expect(days.getByRole("radio", { name: "4" })).toBeChecked();
  await visible(days.getByText("5", { exact: true })).click();
  await main.getByRole("button", { name: "Close" }).click();
  const ask = page.getByRole("dialog", { name: "Discard changes?" });
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "Keep editing" }).click();
  await expect(ask).toBeHidden();
  await expect(page).toHaveURL(/\/onboarding\/training/);

  await main.getByRole("button", { name: "Close" }).click();
  await ask.getByRole("button", { name: "Discard" }).click();
  await expect(page).toHaveURL(/\/settings$/);

  // Discarded: still 4. Save (unchanged) returns to Settings.
  await page.getByRole("link", { name: /Training setup/ }).click();
  await expect(days.getByRole("radio", { name: "4" })).toBeChecked();
  await main.getByRole("button", { name: "SAVE" }).click();
  await expect(page).toHaveURL(/\/settings$/);
});

test("Redo onboarding: no Back on the first step; Continue and Back keep the way back to Settings", async ({
  page,
}) => {
  const main = page.getByRole("main");
  await page.goto("/settings");
  await page.getByRole("link", { name: /Redo onboarding/ }).click();
  await expect(page).toHaveURL(/\/onboarding\/about/);
  await expect(main.getByRole("link", { name: "Back" })).toHaveCount(0);
  await expect(main.getByRole("link", { name: "Close" })).toBeVisible();

  // Continue from Goal (About would log today's weight): the return path travels along.
  await page.goto("/onboarding/goal?from=%2Fsettings");
  await main.getByRole("button", { name: "CONTINUE" }).click();
  await expect(page).toHaveURL(/\/onboarding\/training\?from=%2Fsettings$/);
  await main.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/onboarding\/goal\?from=%2Fsettings$/);
  await main.getByRole("link", { name: "Close" }).click();
  await expect(page).toHaveURL(/\/settings$/);
});
