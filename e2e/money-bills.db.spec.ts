import { expect, type Page, test } from "@playwright/test";

import {
  insertLifeTasks,
  resetMoney,
  setupMoneyWithPeriod,
} from "./db-cleanup";
import { skipTop3Prompt } from "./life-top3";
import { ordinalDay } from "@/lib/rules/money/bills";

import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Money batch 2, bills: a new bill makes its Life task; ticking it asks "How much?" and
// logs the expense (History's Bills chip), with Undo; a Life task turned into a bill
// with "This is a bill" can be skipped once; Home's Bills card; deleting a bill.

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

/** The e2e user's today (UTC, see supabase/tests/e2e_seed.sql). */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function todayDay(): number {
  return new Date().getUTCDate();
}

/** Waits for the server action a click starts. */
async function clickAndSave(page: Page, click: () => Promise<void>) {
  await Promise.all([
    page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        r.request().headers()["next-action"] !== undefined &&
        r.ok(),
    ),
    click(),
  ]);
}

test("new bill → Life tick → How much? → expense in History's Bills, with Undo", async ({
  page,
}) => {
  await page.goto("/money/bills");
  await page.getByRole("link", { name: "New bill" }).click();
  await expect(page).toHaveURL(/\/money\/bills\/new$/);
  await visible(page.getByLabel("NAME")).fill("E2E Power");
  await page.getByRole("button", { name: "Utilities", exact: true }).click();
  // Due today (picking the next due day sets the due day too).
  await visible(page.getByLabel("NEXT DUE")).fill(today());
  await expect(visible(page.getByLabel("DUE DAY"))).toHaveValue(
    String(todayDay()),
  );
  await visible(page.getByLabel("USUAL AMOUNT (€, OPTIONAL)")).fill("48");
  await expect(
    visible(
      page.getByText(`Pay E2E Power · ${ordinalDay(todayDay())} monthly`),
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save bill" }).click();
  await expect(page).toHaveURL(/\/money\/bills$/);
  await expect(page.getByRole("link", { name: /^E2E Power/ })).toBeVisible();

  // Due today, so it's in Next; its tick asks how much, prefilled with the usual.
  await page.goto("/life/lists/next");
  await page.getByRole("button", { name: "Complete: Pay E2E Power" }).click();
  const sheet = page.getByRole("dialog", { name: "How much?" });
  await expect(
    sheet.getByRole("textbox", { name: "Amount in euros" }),
  ).toHaveValue("48");
  await sheet.getByRole("textbox", { name: "Amount in euros" }).fill("51.20");
  await clickAndSave(page, () =>
    sheet.getByRole("button", { name: "Save · €51.20" }).click(),
  );
  await expect(sheet).toBeHidden();
  const toast = page
    .getByRole("status")
    .filter({ hasText: "Paid: E2E Power · €51.20" });
  await expect(toast).toBeVisible();
  const task = page.getByRole("button", { name: "Complete: Pay E2E Power" });
  // The next one is a month away: hidden in Scheduled until a few days before.
  await expect(task).toHaveCount(0);

  // Undo: the task is back and the expense gone.
  await clickAndSave(page, () =>
    toast.getByRole("button", { name: "Undo" }).click(),
  );
  await expect(task).toBeVisible();
  await page.goto("/money/history?bills=1");
  await expect(page.getByRole("link", { name: /^E2E Power/ })).toHaveCount(0);

  // Paid again: History's Bills chip lists it.
  await page.goto("/life/lists/next");
  await task.click();
  await expect(
    sheet.getByRole("textbox", { name: "Amount in euros" }),
  ).toHaveValue("48");
  await clickAndSave(page, () =>
    sheet.getByRole("button", { name: "Save · €48" }).click(),
  );
  await expect(task).toHaveCount(0);
  await page.goto("/money/history");
  await page.getByRole("link", { name: "Bills", exact: true }).click();
  await expect(page).toHaveURL(/bills=1/);
  await expect(
    page.getByRole("link", { name: /^E2E Power.*−€48/ }),
  ).toBeVisible();

  // Home's Bills card: paid this period.
  await page.goto("/money");
  const card = page.getByRole("region", { name: "Bills this period" });
  await expect(visible(card.getByText("E2E Power"))).toBeVisible();
  await expect(visible(card.getByText("€48", { exact: true }))).toBeVisible();
});

test("This is a bill: a Life task becomes a bill, Skip this time logs nothing", async ({
  page,
}) => {
  await insertLifeTasks([{ title: "E2E bill Water", list: "next" }]);
  await page.goto("/life/lists/next");
  await page.getByRole("button", { name: "Open: E2E bill Water" }).click();
  const taskSheet = page.getByRole("dialog", { name: "Task" });
  const toggle = taskSheet.getByRole("switch", { name: "This is a bill" });
  await toggle.click();
  await expect(page).toHaveURL(/\/money\/bills\/new\?task=/);
  await expect(visible(page.getByLabel("NAME"))).toHaveValue("E2E bill Water");
  await page.getByRole("button", { name: "Utilities", exact: true }).click();
  // Due today (picking the next due day sets the due day too).
  await visible(page.getByLabel("NEXT DUE")).fill(today());
  await expect(visible(page.getByLabel("DUE DAY"))).toHaveValue(
    String(todayDay()),
  );
  await page.getByRole("button", { name: "Save bill" }).click();
  await expect(page).toHaveURL(/\/life\/lists\/next$/);

  const task = page.getByRole("button", { name: "Complete: E2E bill Water" });
  await task.click();
  const sheet = page.getByRole("dialog", { name: "How much?" });
  await clickAndSave(page, () =>
    sheet.getByRole("button", { name: "Skip this time" }).click(),
  );
  await expect(
    page.getByRole("status").filter({ hasText: "Skipped: E2E bill Water" }),
  ).toBeVisible();
  await expect(task).toHaveCount(0);
  await page.goto("/money/history?bills=1");
  await expect(page.getByRole("link", { name: /^E2E bill Water/ })).toHaveCount(
    0,
  );
});

test("deleting a bill asks about its Life task", async ({ page }) => {
  await page.goto("/money/bills");
  await page.getByRole("link", { name: /^E2E bill Water/ }).click();
  await page.getByRole("button", { name: "Delete bill" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete bill?" });
  await clickAndSave(page, () =>
    confirm.getByRole("button", { name: "Delete bill and task" }).click(),
  );
  await expect(page).toHaveURL(/\/money\/bills$/);
  await expect(page.getByRole("link", { name: /^E2E bill Water/ })).toHaveCount(
    0,
  );
  await expect(page.getByRole("link", { name: /^E2E Power/ })).toBeVisible();
});
