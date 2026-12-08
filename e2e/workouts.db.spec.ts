import { type Page, expect, test } from "@playwright/test";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.

/** A retry can find the previous attempt's session still open: discard it first. */
async function discardActiveSession(page: Page) {
  await page.goto("/train");
  const resume = page.getByRole("link", { name: "Resume workout" });
  if (!(await resume.isVisible())) return;
  await resume.click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  page.once("dialog", (dialog) => void dialog.accept());
  await page
    .getByRole("dialog", { name: "Finish workout" })
    .getByRole("button", { name: "Discard workout" })
    .click();
  await expect(page).toHaveURL(/\/train$/);
}

function waitForAction(page: Page) {
  return page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
}

test("log a gym session with two sets and finish it", async ({ page }) => {
  await discardActiveSession(page);

  await page.goto("/train");
  await page.getByRole("button", { name: /^Gym/ }).click();
  await expect(page).toHaveURL(/\/train\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Empty session")).toBeVisible();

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
  await page.getByLabel("Set 1 weight in kg").fill("60");
  await page.getByLabel("Set 1 reps").fill("8");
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
  await expect(page.getByLabel("Set 2 weight in kg")).toHaveValue("60");
  await expect(page.getByLabel("Set 2 reps")).toHaveValue("8");
  await page.getByRole("button", { name: "Complete set 2" }).click();
  await expect(
    page.getByRole("button", {
      name: "Set 2 of barbell bench press done. Undo",
    }),
  ).toHaveAttribute("aria-pressed", "true");

  // Finish with RPE 7.
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  // Scoped to the sheet: the page has its own FINISH WORKOUT button behind it.
  const finishSheet = page.getByRole("dialog", { name: "Finish workout" });
  await finishSheet.getByRole("button", { name: "RPE 7" }).click();
  await finishSheet.getByRole("button", { name: "FINISH WORKOUT" }).click();

  await expect(page).toHaveURL(/\/$/);
  const card = page.getByRole("region", { name: "Today's session" });
  await expect(card.getByText(/Today · done/)).toBeVisible();
  await expect(card.getByRole("heading", { name: "Gym" })).toBeVisible();
});
