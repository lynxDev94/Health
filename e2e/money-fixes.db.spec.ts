import { expect, test } from "@playwright/test";

import {
  insertLifeTasks,
  openTaskRepeat,
  payBillToday,
  resetMoney,
  setupMoneyWithPeriod,
} from "./db-cleanup";
import { skipTop3Prompt } from "./life-top3";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Fixes from the Money 2/3 report: a bill's Life task repeats only through its bill, a
// bill paid twice in one period shows both payments on Home, and a bill payment can't
// be switched to income.

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await resetMoney();
  await setupMoneyWithPeriod([{ name: "Utilities", color: "#4FD1C5" }]);
});

test.afterAll(async () => {
  await resetMoney();
});

test.beforeEach(async ({ context, baseURL }) => {
  await skipTop3Prompt(context, baseURL);
});

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

test("a bill's Life task shows 'Repeats via its bill' instead of Repeat", async ({
  page,
}) => {
  await page.goto("/money/bills/new");
  await visible(page.getByLabel("NAME")).fill("E2E Gym");
  await page.getByRole("button", { name: "Utilities", exact: true }).click();
  await visible(page.getByLabel("NEXT DUE")).fill(today());
  await page.getByRole("button", { name: "Save bill" }).click();
  await expect(page).toHaveURL(/\/money\/bills$/);

  await page.goto("/life/lists/next");
  await page.getByRole("button", { name: "Open: Pay E2E Gym" }).click();
  const sheet = page.getByRole("dialog", { name: "Task" });
  await expect(visible(sheet.getByText("Repeats via its bill"))).toBeVisible();
  await expect(sheet.getByRole("combobox", { name: "Repeat" })).toHaveCount(0);
});

test("a sheet opened before the task became a bill can't give it Life's repeat", async ({
  page,
  context,
}) => {
  await insertLifeTasks([{ title: "E2E bill Phone", list: "next" }]);
  await page.goto("/life/lists/next");
  await page.getByRole("button", { name: "Open: E2E bill Phone" }).click();
  const sheet = page.getByRole("dialog", { name: "Task" });
  await expect(sheet.getByRole("combobox", { name: "Repeat" })).toBeVisible();

  // Meanwhile, on another screen, the task becomes a bill.
  const other = await context.newPage();
  await other.goto("/life/lists/next");
  await other.getByRole("button", { name: "Open: E2E bill Phone" }).click();
  await other
    .getByRole("dialog", { name: "Task" })
    .getByRole("switch", { name: "This is a bill" })
    .click();
  await expect(other).toHaveURL(/\/money\/bills\/new\?task=/);
  await other.getByRole("button", { name: "Utilities", exact: true }).click();
  await visible(other.getByLabel("NEXT DUE")).fill(today());
  await other.getByRole("button", { name: "Save bill" }).click();
  await expect(other).toHaveURL(/\/life\/lists\/next$/);
  await other.close();

  // The old sheet still offers Repeat; saving it keeps the bill's task unrepeated.
  await sheet.getByRole("combobox", { name: "Repeat" }).selectOption("daily");
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(sheet).toBeHidden();
  expect(await openTaskRepeat("E2E bill Phone")).toBeNull();
});

test("two payments of one bill in a period: the sum, '2 payments'; it stays an expense", async ({
  page,
}) => {
  await payBillToday("E2E Gym", [3000, 3200]);

  await page.goto("/money");
  const card = page.getByRole("region", { name: "Bills this period" });
  await expect(visible(card.getByText("E2E Gym"))).toBeVisible();
  await expect(visible(card.getByText("€62", { exact: true }))).toBeVisible();
  await expect(visible(card.getByText(/^2 payments · last /))).toBeVisible();

  // Editing one of them: Income is off, with the reason.
  await page.goto("/money/history?bills=1");
  await page
    .getByRole("link", { name: /^E2E Gym/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/money\/transactions\//);
  await expect(page.getByRole("radio", { name: "Income" })).toBeDisabled();
  await expect(
    visible(page.getByText(/A payment for E2E Gym, so it stays an expense/)),
  ).toBeVisible();

  // A request sent anyway (the radio switched on by hand) gets the reason, not "Couldn't save".
  const income = page.getByRole("radio", { name: "Income" });
  await income.evaluate((input) => input.removeAttribute("disabled"));
  await income.check({ force: true });
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(
    visible(page.getByRole("alert").filter({ hasText: "stays an expense" })),
  ).toBeVisible();
});
