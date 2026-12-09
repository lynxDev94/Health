import { expect, test } from "@playwright/test";

import { deleteMealsWithItem } from "./db-cleanup";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// The seed sets day_start_hour 0, so "today" is the UTC date.

// Ten days ago: inside the 30-day view, and away from today's totals other specs check.
const DAY = new Date(Date.now() - 10 * 86_400_000);
const DAY_ISO = DAY.toISOString().slice(0, 10);
const DAY_LABEL = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
}).format(DAY);

const MEAL_PREFIX = "Trend bowl ";

// The meal is 8000 kcal: left behind, it would crowd later runs' top foods.
test.afterAll(async () => {
  await deleteMealsWithItem(MEAL_PREFIX);
});

test("food log trends: reach it from Today, see a logged food, open a day", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const name = `${MEAL_PREFIX}${Date.now()}`;

  // Log a large meal, so it leads the 30 days' top foods by calories.
  await page.goto(`/food/new?date=${DAY_ISO}`);
  await page.getByRole("link", { name: "Enter them manually" }).click();
  await visible(page.getByLabel("ITEM", { exact: true })).fill(name);
  await visible(page.getByLabel("AMOUNT G")).fill("1000");
  await visible(page.getByLabel("KCAL", { exact: true })).fill("8000");
  await visible(page.getByLabel("PROTEIN G")).fill("300");
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "SAVE TO LOG" }).click();
  await expect(page).toHaveURL(/\/food\?date=/);

  // Today: the Food log button under Add food.
  await page.goto("/");
  await page
    .getByRole("region", { name: "Calories and protein" })
    .getByRole("link", { name: "Food log", exact: true })
    .click();
  await expect(page).toHaveURL(/\/food$/);

  await page
    .getByRole("navigation", { name: "Food log view" })
    .getByRole("link", { name: "Trends" })
    .click();
  await expect(page).toHaveURL(/view=trends/);
  await expect(page.getByRole("link", { name: "This week" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByRole("term").filter({ hasText: "AVG KCAL" }),
  ).toBeVisible();

  // 30 days: the meal leads the top foods, and the weight section shows.
  await page.getByRole("link", { name: "30 days" }).click();
  await expect(page).toHaveURL(/range=30/);
  await expect(
    page
      .getByRole("region", { name: "Top foods by calories" })
      .getByRole("listitem")
      .filter({ hasText: name }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Weight, weekly" }),
  ).toBeVisible();

  // Tapping that day's column opens it in the Day tab.
  await page
    .getByRole("figure", { name: /Calories/ })
    .getByRole("link", { name: new RegExp(`^${DAY_LABEL}: `) })
    .click();
  await expect(page).toHaveURL(new RegExp(`/food\\?date=${DAY_ISO}$`));
  await expect(
    page
      .getByRole("navigation", { name: "Food log view" })
      .getByRole("link", { name: "Day" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("button", { name: `${name} 1000 g` }),
  ).toBeVisible();
});

test("Add food has a Food log button", async ({ page }) => {
  await page.goto("/food/new");
  await page
    .getByRole("main")
    .getByRole("link", { name: "Food log", exact: true })
    .click();
  await expect(page).toHaveURL(/\/food$/);
});
