import { expect, type Page, test } from "@playwright/test";

import { resetMoney, setupMoneyWithPeriod } from "./db-cleanup";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Money batch 3: a new goal → Add money with Undo → Salary arrived with its split →
// the goal's total → an account on Home's Net worth card → delete a salary and Undo.

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await resetMoney();
  await setupMoneyWithPeriod([{ name: "Groceries", color: "#C6F25B" }]);
});

test.afterAll(async () => {
  await resetMoney();
});

/** "2027-09": nine months after this one (the month input's value). */
function monthsAhead(months: number): string {
  const date = new Date();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 7);
}

function euros(text: string | null): number {
  return Number((text ?? "").replace(/[^\d]/g, ""));
}

async function goalCard(page: Page) {
  return page.getByRole("link", { name: /Trip to Japan/ });
}

test("New goal, Add money with Undo", async ({ page }) => {
  await page.goto("/money/goals");
  await page.getByRole("link", { name: "New goal" }).click();
  await expect(page).toHaveURL(/\/money\/goals\/new$/);
  await visible(page.getByLabel("NAME")).fill("Trip to Japan");
  await visible(page.getByLabel("TARGET (€)")).fill("2000");
  await visible(page.getByLabel("BY (OPTIONAL)")).fill(monthsAhead(9));
  await expect(
    page.getByRole("status", { name: "To make it on time, per month" }),
  ).toHaveText(/€223/);
  await page.getByRole("button", { name: "Save goal" }).click();
  await expect(page).toHaveURL(/\/money\/goals$/);
  const card = await goalCard(page);
  await expect(card).toContainText("€0");
  await expect(card).toContainText("of €2,000 · 0%");

  await page.getByRole("button", { name: "Add money" }).click();
  const sheet = page.getByRole("dialog", { name: "Add money" });
  await sheet.getByRole("button", { name: "Trip to Japan" }).click();
  await visible(sheet.getByLabel("AMOUNT (€)")).fill("100");
  await sheet.getByRole("button", { name: "Add", exact: true }).click();
  await expect(card).toContainText("of €2,000 · 5%");

  // Undo takes it back out.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(card).toContainText("of €2,000 · 0%");
});

test("Salary arrived: the goal's share, in €10 steps", async ({ page }) => {
  await page.goto("/money/salary");
  const share = page.getByRole("status", { name: "Trip to Japan" });
  // €2,000 by nine months from now: €223 a month, suggested as €230.
  await expect(share).toHaveText("€230");
  await page.getByRole("button", { name: "More trip to japan" }).click();
  await expect(share).toHaveText("€240");
  const amount = euros(await share.textContent());
  await page.getByRole("button", { name: "Start new period" }).click();
  await expect(page).toHaveURL(/\/money$/);

  // Home's Goals card, then the Goals tab: the payday's share is in.
  await expect(visible(page.getByText(`€${amount} / €2,000`))).toBeVisible();
  await page.goto("/money/goals");
  await expect(await goalCard(page)).toContainText(`€${amount}`);
});

test("Accounts: a balance on Home's Net worth card", async ({ page }) => {
  await page.goto("/money");
  await page.getByRole("link", { name: "Accounts", exact: true }).click();
  await expect(page).toHaveURL(/\/money\/accounts$/);
  await page.getByRole("button", { name: "Add account" }).click();
  const sheet = page.getByRole("dialog", { name: "New account" });
  await visible(sheet.getByLabel("NAME")).fill("Bank");
  await visible(sheet.getByLabel("BALANCE TODAY (€)")).fill("1200");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByRole("button", { name: /Bank.*€1,200/ }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Close" }).click();
  await expect(page).toHaveURL(/\/money$/);
  const worth = page.getByRole("region", { name: "Net worth" });
  await expect(worth).toContainText("€1,200");
  await expect(worth).toContainText("Updated");
});

test("Deleting a salary takes its share; Undo brings both back", async ({
  page,
}) => {
  await page.goto("/money/history");
  const salary = page.getByRole("link", { name: /^Salary.*\+€2,600/ }).first();
  await salary.click();
  await expect(page).toHaveURL(/\/money\/salary\/[0-9a-f-]+$/);
  await expect(page.getByRole("status", { name: "Trip to Japan" })).toHaveText(
    "€240",
  );
  await page.getByRole("button", { name: "Delete salary" }).click();
  await expect(page).toHaveURL(/\/money\/history$/);
  await expect(
    page.getByRole("link", { name: /^Salary.*\+€2,600/ }),
  ).toHaveCount(1);
  const undone = page.waitForResponse(
    (r) =>
      r.request().method() === "POST" &&
      r.request().headers()["next-action"] !== undefined,
  );
  await page.getByRole("button", { name: "Undo" }).click();
  await undone;
  await expect(visible(page.getByText(/Couldn.t undo/))).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /^Salary.*\+€2,600/ }),
  ).toHaveCount(2);

  await page.goto("/money/goals");
  await expect(await goalCard(page)).toContainText("€240");
});
