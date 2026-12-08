import { expect, type Page, test } from "@playwright/test";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.

/** kcal eaten today, read from Today's "Eaten 1,640 / 2,300" line. */
async function eatenToday(page: Page): Promise<number> {
  await page.goto("/");
  const summary = page.getByRole("region", { name: "Calories and protein" });
  await expect(summary).toContainText("KCAL LEFT");
  const text =
    (await summary
      .getByText(/^[\d,]+ \/ [\d,]+$/)
      .first()
      .textContent()) ?? "";
  return Number(text.split("/")[0]?.replace(/[^\d]/g, ""));
}

test("log a manual meal and see it on Today and in the food log", async ({
  page,
}) => {
  const name = `Oat bowl ${Date.now()}`;
  const before = await eatenToday(page);

  await page.getByRole("link", { name: /ADD FOOD/ }).click();
  await expect(page).toHaveURL(/\/food\/new/);
  await page.getByRole("link", { name: "Manual", exact: true }).click();
  await expect(page).toHaveURL(/\/food\/new\/confirm/);

  await page.getByLabel("ITEM", { exact: true }).fill(name);
  await page.getByLabel("AMOUNT G").fill("250");
  await page.getByLabel("KCAL", { exact: true }).fill("500");
  await page.getByLabel("PROTEIN G").fill("20");
  await page.getByRole("button", { name: "Done" }).click();
  // Role-based or scoped to <main>: streaming and the previous screen can leave hidden
  // copies of the same text in the DOM (docs/decisions.md).
  const main = page.getByRole("main");
  await expect(main.getByText(name)).toBeVisible();
  await expect(main.getByText("500 KCAL", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "SAVE TO LOG" }).click();
  await expect(page).toHaveURL(/\/food\?date=/);
  const logged = page.getByRole("button", { name: `${name} 250 g` });
  await expect(logged).toBeVisible();

  await page.reload();
  await expect(logged).toBeVisible();

  expect(await eatenToday(page)).toBe(before + 500);
});

test("mark yesterday as not fully logged", async ({ page }) => {
  const yesterday = new Date(Date.now() - 86_400_000)
    .toISOString()
    .slice(0, 10);
  await page.goto(`/food?date=${yesterday}`);
  const toggle = page.getByRole("checkbox", { name: /Not fully logged/ });
  await expect(toggle).toBeVisible();

  // Retry-safe: a first attempt may already have set it.
  if (!(await toggle.isChecked())) {
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
      toggle.click(),
    ]);
  }
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: /Not fully logged/ }),
  ).toBeChecked();
});
