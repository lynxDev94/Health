import { type Page, expect } from "@playwright/test";

/** A retry can find the previous attempt's session still open: discard it first. */
export async function discardActiveSession(page: Page) {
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
  // A timer session that hasn't started has Discard on its setup screen; a gym session
  // (or a started timer) discards from the Finish sheet.
  const discardOnSetup = page.getByRole("button", { name: "Discard workout" });
  const finish = page.getByRole("button", { name: "Finish", exact: true });
  await expect(discardOnSetup.or(finish).first()).toBeVisible();
  if (await discardOnSetup.isVisible()) {
    await discardOnSetup.click();
  } else {
    await finish.click();
    await page
      .getByRole("dialog", { name: "Finish workout" })
      .getByRole("button", { name: "Discard workout" })
      .click();
  }
  await expect(page).toHaveURL(/\/train$/);
}

/** Train → Gym asks what to start from (the seed has routines): start an empty session. */
export async function startEmptyGymSession(page: Page) {
  await page.getByRole("button", { name: /^Gym/ }).click();
  await pickEmptyGymSession(page);
}

/** With the Gym picker open, starts an empty session. */
export async function pickEmptyGymSession(page: Page) {
  await page
    .getByRole("dialog", { name: "Gym" })
    .getByRole("button", { name: /^Empty session/ })
    .click();
  await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);
}
