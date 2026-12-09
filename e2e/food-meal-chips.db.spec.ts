import { expect, test } from "@playwright/test";

import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// iPhone width, tapped with touch.
test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

/** An unselected chip has no fill. */
const CLEAR = "rgba(0, 0, 0, 0)";

test("meal chips are single-select, changeable, and carried into every way to log", async ({
  page,
}) => {
  await page.goto("/food/new");
  const day = page.getByRole("group", { name: "Day" });
  const meal = page.getByRole("group", { name: "Meal" });

  // Changing the day leaves the earlier screens mounted (hidden, for Back): their
  // chips must not take over this screen's choice.
  await visible(day.getByText("Yesterday", { exact: true })).tap();
  await expect(page).toHaveURL(/date=/);
  await expect(day.getByRole("radio", { name: "Yesterday" })).toBeChecked();
  await visible(day.getByText("Today", { exact: true })).tap();
  await expect(day.getByRole("radio", { name: "Today" })).toBeChecked();

  const chips = ["Breakfast", "Lunch", "Snack", "Dinner"];
  for (const name of ["Lunch", "Dinner", "Snack", "Breakfast", "Lunch"]) {
    await visible(meal.getByText(name, { exact: true })).tap();
    await expect(meal.getByRole("radio", { name })).toBeChecked();
    await expect(meal.getByRole("radio", { checked: true })).toHaveCount(1);
    // What the eye sees: only the chosen chip is filled (the bug showed none).
    for (const chip of chips) {
      const label = visible(meal.getByText(chip, { exact: true }));
      if (chip === name) {
        await expect(label).not.toHaveCSS("background-color", CLEAR);
      } else {
        await expect(label).toHaveCSS("background-color", CLEAR);
      }
    }
  }

  // The choice goes with every way to log.
  await visible(meal.getByText("Snack", { exact: true })).tap();
  await expect(meal.getByRole("radio", { name: "Snack" })).toBeChecked();
  for (const link of [
    page.getByRole("link", { name: /SCAN YOUR MEAL/ }),
    page.getByRole("link", { name: "Barcode" }),
    page.getByRole("link", { name: "Label" }),
    page.getByRole("link", { name: "Enter them manually" }),
  ]) {
    await expect(link).toHaveAttribute("href", /meal=snack/);
  }
  // Describe: the typed text goes to the scan with the meal.
  await visible(page.getByLabel("DESCRIBE WHAT YOU ATE")).fill("2 eggs");
  await page.getByRole("button", { name: "Estimate" }).click();
  await expect(page).toHaveURL(/\/food\/new\/scan\?kind=text&.*meal=snack/);
});
