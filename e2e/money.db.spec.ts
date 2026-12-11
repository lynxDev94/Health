import { expect, type Locator, type Page, test } from "@playwright/test";

import { resetMoney, seedMoneyPeriods } from "./db-cleanup";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Money batch 1: setup → salary → expenses (one picked by its note) → Home numbers →
// edit and delete with Undo in History → categories (create, reorder, delete moving its
// expenses) → Set limits after three seeded periods.

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await resetMoney();
});

test.afterAll(async () => {
  await resetMoney();
});

/** The e2e user's day: UTC, day starting at midnight (supabase/tests/e2e_seed.sql). */
function daysAgo(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

/** Waits for a server action (a POST with the Next-Action header) to come back. */
function savedAction(page: Page) {
  return page.waitForResponse(
    (r) =>
      r.request().method() === "POST" &&
      r.request().headers()["next-action"] !== undefined &&
      r.ok(),
  );
}

async function addExpense(
  page: Page,
  input: { amount: string; note?: string; category?: string },
) {
  await page.getByRole("link", { name: "Add", exact: true }).click();
  await expect(page).toHaveURL(/\/money\/add$/);
  await visible(page.getByLabel("Amount in euros")).fill(input.amount);
  if (input.note)
    await visible(page.getByLabel("Where / note")).fill(input.note);
  if (input.category)
    await page
      .getByRole("button", { name: input.category, exact: true })
      .click();
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page).toHaveURL(/\/money$/);
}

/** Holds the mouse on a row past the long press, then drags it above another row. */
async function dragAbove(page: Page, row: Locator, target: Locator) {
  const from = await row.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("rows not on screen");
  await page.mouse.move(from.x + 60, from.y + from.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(450);
  await page.mouse.move(from.x + 60, to.y + 2, { steps: 12 });
  await page.mouse.move(from.x + 60, to.y + 1, { steps: 2 });
  await page.mouse.up();
}

/** Drags a History row to the left, like a finger swipe. */
async function swipeLeft(page: Page, row: Locator) {
  await row.scrollIntoViewIfNeeded();
  const box = await row.boundingBox();
  if (!box) throw new Error("row not on screen");
  const y = box.y + box.height / 2;
  const x = box.x + box.width - 10;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 10; step++)
    await page.mouse.move(x - step * 20, y);
  await page.mouse.up();
}

test("setup, salary, three expenses (one by its note), Home numbers", async ({
  page,
}) => {
  // Home sends a new user to setup.
  await page.goto("/money");
  await expect(page).toHaveURL(/\/money\/setup$/);
  await visible(page.getByLabel("USUAL SALARY (€)")).fill("2600");
  await visible(page.getByLabel("USUAL SAVINGS PER PAYDAY (€)")).fill("400");
  await visible(
    page.getByLabel("USUAL PAYDAY (DAY OF THE MONTH)"),
  ).selectOption("25");
  await page.getByRole("button", { name: "Remove Car" }).click();
  await page.getByRole("button", { name: "Finish" }).click();

  // Finish opens Salary arrived, prefilled with the usual salary.
  await expect(page).toHaveURL(/\/money\/salary$/);
  await expect(visible(page.getByLabel("AMOUNT"))).toHaveValue("2600");
  await expect(
    page.getByRole("status", { name: "Planned to spend" }),
  ).toHaveText("€2,200");
  await page.getByRole("button", { name: "Less savings" }).click();
  await expect(
    page.getByRole("status", { name: "Planned to spend" }),
  ).toHaveText("€2,250");
  await page.getByRole("button", { name: "More savings" }).click();
  await page.getByRole("button", { name: "Start new period" }).click();
  await expect(page).toHaveURL(/\/money$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "€2,200 LEFT",
  );

  // Three expenses; the second is picked by its note ("Rimi" → Groceries).
  await addExpense(page, {
    amount: "23,40",
    note: "E2E Rimi",
    category: "Groceries",
  });
  await expect(
    visible(page.getByText("Saved: €23.40 · Groceries")),
  ).toHaveCount(1);

  await page.getByRole("link", { name: "Add", exact: true }).click();
  // A fresh form, not the one kept from the first add.
  await expect(visible(page.getByLabel("Where / note"))).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Groceries", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await visible(page.getByLabel("Amount in euros")).fill("10");
  await visible(page.getByLabel("Where / note")).fill("e2e rimi");
  await expect(
    page.getByRole("button", { name: "Groceries", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Save · €10" }).click();
  await expect(page).toHaveURL(/\/money$/);

  await addExpense(page, { amount: "50", category: "Eating out" });

  // Planned €2,200 − spent €83.40.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "€2,117 LEFT",
  );
  await expect(visible(page.getByText("€83 / €2,200 planned"))).toHaveCount(1);
  await expect(
    visible(page.getByText(/a day is safe to spend until a typical payday/)),
  ).toHaveCount(1);
  const groceries = page.getByRole("link", { name: /^Groceries/ });
  await expect(groceries).toContainText("€33");
  await expect(groceries).toContainText("No limit");
  await expect(page.getByRole("link", { name: /^Eating out/ })).toContainText(
    "€50",
  );
});

test("History: edit an expense, delete it with Undo", async ({ page }) => {
  await page.goto("/money/history");
  // The salary that started the period is listed too (not editable here).
  await expect(
    visible(page.getByText("Income · New period started")),
  ).toHaveCount(1);
  const rimi = page.getByRole("link", { name: /^E2E Rimi.*−€23\.40/ });
  await rimi.click();
  await expect(page).toHaveURL(/\/money\/transactions\//);
  await visible(page.getByLabel("Amount in euros")).fill("25");
  await page.getByRole("button", { name: "Save · €25" }).click();
  await expect(page).toHaveURL(/\/money\/history$/);
  const edited = page.getByRole("link", { name: /^E2E Rimi.*−€25/ });
  await expect(edited).toBeVisible();

  // Swipe left → Delete, then Undo brings it back.
  const deleted = savedAction(page);
  await swipeLeft(page, edited);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await deleted;
  await expect(edited).toBeHidden();
  await expect(visible(page.getByText("Deleted: E2E Rimi"))).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(edited).toBeVisible();
  await page.reload();
  await expect(edited).toBeVisible();
});

test("History: edit a salary, delete it with Undo", async ({ page }) => {
  await page.goto("/money/history");
  const salary = page.getByRole("link", { name: /^Salary.*\+€2,600/ });

  // Tap → the Salary arrived form for this salary: €50 more savings.
  await salary.click();
  await expect(page).toHaveURL(/\/money\/salary\/[0-9a-f-]+$/);
  await expect(visible(page.getByLabel("AMOUNT"))).toHaveValue("2600");
  await page.getByRole("button", { name: "More savings" }).click();
  await expect(
    page.getByRole("status", { name: "Planned to spend" }),
  ).toHaveText("€2,150");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/money\/history$/);

  // Planned €2,150 − spent €85 (25 + 10 + 50).
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "€2,065 LEFT",
  );

  // Back to €400 savings for the tests after this one.
  await page.goto("/money/history");
  await salary.click();
  await page.getByRole("button", { name: "Less savings" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/money\/history$/);

  // Swipe left → Delete; Undo puts the same salary back.
  const deleted = savedAction(page);
  await swipeLeft(page, salary);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await deleted;
  await expect(visible(page.getByText("Deleted: Salary"))).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(salary).toBeVisible();
  await page.goto("/money");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "€2,115 LEFT",
  );
});

test("Categories: create, reorder, delete moving its expenses", async ({
  page,
}) => {
  await page.goto("/money/categories");
  await page.getByRole("button", { name: "New category" }).click();
  const sheet = page.getByRole("dialog", { name: "New category" });
  await visible(sheet.getByLabel("NAME")).fill("E2E Pets");
  await sheet.getByRole("button", { name: "Create category" }).click();
  await expect(sheet).toBeHidden();
  const pets = page.getByRole("button", { name: "Edit E2E Pets" });
  const groceries = page.getByRole("button", { name: "Edit Groceries" });
  await expect(pets).toBeVisible();

  // Long-press drag Pets to the top; it stays there after a reload.
  const moved = savedAction(page);
  await dragAbove(page, pets, groceries);
  await moved;
  const rows = page.getByRole("button", { name: /^Edit / });
  await expect(rows.first()).toHaveAccessibleName("Edit E2E Pets");
  await page.reload();
  await expect(rows.first()).toHaveAccessibleName("Edit E2E Pets");

  // An expense in it, then delete it: the expense moves to Other.
  await page.goto("/money");
  await addExpense(page, {
    amount: "7",
    note: "E2E food",
    category: "E2E Pets",
  });
  await page.goto("/money/categories");
  await pets.click();
  await page
    .getByRole("dialog", { name: "E2E Pets" })
    .getByRole("button", { name: "Delete category" })
    .click();
  const confirm = page.getByRole("dialog", { name: 'Delete "E2E Pets"?' });
  await expect(visible(confirm.getByText(/It has/))).toContainText("1 expense");
  await expect(confirm.getByRole("radio", { name: "Other" })).toBeChecked();
  await confirm.getByRole("button", { name: "Move & delete" }).click();
  await expect(confirm).toBeHidden();
  await expect(pets).toBeHidden();

  await page.goto("/money/history");
  await page.getByRole("link", { name: "Other", exact: true }).click();
  await expect(
    page.getByRole("link", { name: /^E2E food.*Other.*−€7/ }),
  ).toBeVisible();
});

test("Set limits after three finished periods", async ({ page }) => {
  await seedMoneyPeriods(
    [90, 60, 30].map((days) => ({
      startDate: daysAgo(days),
      salaryCents: 260000,
      savingsCents: 40000,
      expenses: { Groceries: 30000, "Eating out": 12000 },
    })),
  );

  await page.goto("/money");
  await expect(
    page.getByRole("heading", { name: "You have 3 paydays of history" }),
  ).toBeVisible();
  // Before limits: usual amounts on the tiles.
  await expect(page.getByRole("link", { name: /^Groceries/ })).toContainText(
    "≈ usual €300",
  );
  await page.getByRole("link", { name: "Set limits" }).click();
  await expect(page).toHaveURL(/\/money\/limits$/);

  // Usual €300 → +5 % → up to the next €10: €320; €120 → €130.
  await expect(
    page.getByRole("status", { name: "Groceries limit" }),
  ).toHaveText("€320");
  await expect(
    page.getByRole("status", { name: "Eating out limit" }),
  ).toHaveText("€130");
  await page.getByRole("button", { name: "More groceries limit" }).click();
  await expect(
    page.getByRole("status", { name: "Groceries limit" }),
  ).toHaveText("€330");
  await page.getByRole("checkbox", { name: "Limit Eating out" }).uncheck();
  await expect(page.getByRole("status", { name: "Limits total" })).toHaveText(
    "€330 of €2,200 planned",
  );
  await page.getByRole("button", { name: "Save limits" }).click();
  await expect(page).toHaveURL(/\/money$/);

  // Groceries this period: €25 + €10.
  const groceries = page.getByRole("link", { name: /^Groceries/ });
  await expect(groceries).toContainText("€295 left of €330");
  await expect(page.getByRole("link", { name: /^Eating out/ })).toContainText(
    "≈ usual €120",
  );
});

test("Charts: 3 periods, a category's trend, Worth knowing", async ({
  page,
}) => {
  // The three seeded periods above are the last three finished ones.
  await page.goto("/money/charts");
  await expect(
    page.getByRole("heading", { name: "Where it went" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "3 periods" }).click();
  await expect(page).toHaveURL(/range=three/);
  await expect(page.getByRole("link", { name: "3 periods" })).toHaveAttribute(
    "aria-current",
    "true",
  );
  await expect(
    page.getByRole("img", { name: /^Spending by category, €1,260 total/ }),
  ).toBeVisible();
  const groceries = page.getByRole("link", { name: /^Groceries.*€900/ });
  await groceries.click();
  await expect(groceries).toHaveAttribute("aria-current", "true");
  await expect(
    page.getByRole("heading", { name: "Groceries over time" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Worth knowing" }),
  ).toBeVisible();
  await expect(visible(page.getByText("Comes after 3 paydays."))).toHaveCount(
    0,
  );
});
