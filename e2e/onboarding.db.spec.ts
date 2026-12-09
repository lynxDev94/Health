import { expect, test } from "@playwright/test";

import { formatNumber } from "@/lib/format-number";
import { dailyTargets } from "@/lib/rules/nutrition/daily-targets";

import { ONBOARD_AUTH_STATE_PATH } from "./test-user";
import { visible } from "./visible";

// The seeded onboarding user (UTC time zone), not the main e2e user.
test.use({ storageState: ONBOARD_AUTH_STATE_PATH });

test("onboarding saves the profile and Today shows the targets", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  // A retried run may already have finished onboarding; the steps can be redone.
  if (testInfo.retry === 0)
    await expect(page).toHaveURL(/\/onboarding\/about$/);
  await page.goto("/onboarding/about");

  // Scoped to <main>: the streamed page can leave a hidden copy in the DOM.
  const main = page.getByRole("main");

  // 1. About you
  await visible(main.getByText("Male", { exact: true })).click();
  await visible(main.getByLabel("BIRTH YEAR")).fill("1995");
  await visible(main.getByLabel("HEIGHT")).fill("183");
  await visible(main.getByLabel("CURRENT WEIGHT")).fill("110");
  await visible(main.getByText("Desk job")).click();
  await main.getByRole("button", { name: "CONTINUE" }).click();

  // 2. Goal
  await expect(page).toHaveURL(/\/onboarding\/goal$/);
  await visible(main.getByText("Lose fat")).click();
  await visible(main.getByLabel("GOAL WEIGHT")).fill("90");
  const strong = main.getByRole("checkbox", { name: "Strong" });
  if (!(await strong.isChecked()))
    await visible(main.getByText("Strong", { exact: true })).click();
  await main.getByRole("button", { name: "CONTINUE" }).click();

  // 3. Training
  await expect(page).toHaveURL(/\/onboarding\/training$/);
  await visible(
    page
      .getByRole("group", { name: "DAYS PER WEEK" })
      .getByText("5", { exact: true }),
  ).click();
  const gym = main.getByRole("checkbox", { name: "Gym" });
  if (!(await gym.isChecked()))
    await visible(main.getByText("Gym", { exact: true })).click();
  await main.getByRole("button", { name: "CONTINUE" }).click();

  // 4. Look, with the starting targets computed by the same rules as the app.
  await expect(page).toHaveURL(/\/onboarding\/look$/);
  const today = new Date().toISOString().slice(0, 10);
  const expected = dailyTargets(
    {
      sex: "male",
      birthYear: 1995,
      heightCm: 183,
      activityLevel: "desk",
      trainingDays: 5,
      goalDirection: "lose",
      goalWeightKg: 90,
      deficitKcal: 500,
      adjustmentKcal: 0,
    },
    110,
    today,
  );
  const startingTargets = main.getByRole("region", {
    name: "YOUR STARTING TARGETS",
  });
  await expect(
    visible(
      startingTargets.getByText(formatNumber(expected.kcal), { exact: true }),
    ),
  ).toBeVisible();
  await expect(
    visible(
      startingTargets.getByText(`${expected.proteinG} g`, { exact: true }),
    ),
  ).toBeVisible();
  await main.getByRole("button", { name: "START" }).click();

  // Today: nothing eaten yet, so everything is left.
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", {
      name: `${formatNumber(expected.kcal)} KCAL LEFT`,
    }),
  ).toBeVisible();
  await expect(
    visible(page.getByText(`0 / ${expected.proteinG} g`)),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: `${formatNumber(expected.kcal)} KCAL LEFT`,
    }),
  ).toBeVisible();

  // No weekly template yet: Today asks to set up the week instead of "0 of 0".
  await expect(
    page.getByRole("link", { name: "Set up week", exact: true }),
  ).toHaveAttribute("href", "/calendar/template");
  await expect(
    page.getByRole("region", { name: "Today's session" }),
  ).toContainText("Set up your week");

  // Body & goals (through Settings) shows the weight from onboarding.
  await page.getByRole("link", { name: "Profile and settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByRole("link", { name: /^Body & goals/ }).click();
  await expect(page).toHaveURL(/\/body$/);
  await expect(page.getByRole("region", { name: "Weight" })).toContainText(
    "110",
  );
});
