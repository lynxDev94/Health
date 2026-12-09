import { expect, type Page, test } from "@playwright/test";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.

/** kcal eaten today, read from Today's "Eaten 1,640 / 2,300" line. */
async function eatenToday(page: Page): Promise<number> {
  await page.goto("/");
  const summary = page.getByRole("region", { name: "Calories and protein" });
  await expect(summary).toContainText("KCAL LEFT");
  const text =
    (await visible(summary.getByText(/^[\d,]+ \/ [\d,]+$/))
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
  await page.getByRole("link", { name: "Enter them manually" }).click();
  await expect(page).toHaveURL(/\/food\/new\/confirm/);

  await visible(page.getByLabel("ITEM", { exact: true })).fill(name);
  await visible(page.getByLabel("AMOUNT G")).fill("250");
  await visible(page.getByLabel("KCAL", { exact: true })).fill("500");
  await visible(page.getByLabel("PROTEIN G")).fill("20");
  await page.getByRole("button", { name: "Done" }).click();
  // Role-based or scoped to <main>: streaming and the previous screen can leave hidden
  // copies of the same text in the DOM (docs/decisions.md).
  const main = page.getByRole("main");
  await expect(visible(main.getByText(name))).toBeVisible();
  await expect(
    visible(main.getByText("500 KCAL", { exact: true })),
  ).toBeVisible();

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

test.describe("long item names at 375 px", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("wrap instead of truncating, with the grams stepper on its own row", async ({
    page,
  }) => {
    // 76 characters (items allow 80), in capitals so it needs three lines at 375 px.
    const name = `GRILLED CHICKEN BREAST, SWEET POTATO, BROCCOLI, GARLIC YOGHURT ${Date.now()}`;
    await page.goto("/food/new/confirm?source=manual");
    const main = page.getByRole("main");
    await visible(main.getByLabel("ITEM", { exact: true })).fill(name);
    await visible(main.getByLabel("AMOUNT G")).fill("350");
    await visible(main.getByLabel("KCAL", { exact: true })).fill("620");
    await visible(main.getByLabel("PROTEIN G")).fill("48");
    await page.getByRole("button", { name: "Done" }).click();

    const nameButton = main.getByRole("button", { name, exact: true });
    const nameText = visible(nameButton.locator("[data-item-name]"));
    await expect(nameButton).toHaveAttribute("aria-expanded", "false");
    // Clamped to two lines (this name needs more at 375 px), the whole name on tap.
    const overflows = () =>
      nameText.evaluate((el) => el.scrollHeight > el.clientHeight + 1);
    const lineHeight = await nameText.evaluate((el) =>
      parseFloat(getComputedStyle(el).lineHeight),
    );
    expect(await overflows()).toBe(true);
    const clamped = await nameText.boundingBox();
    expect(clamped).not.toBeNull();
    expect(clamped!.height).toBeLessThanOrEqual(lineHeight * 2 + 1);
    await nameButton.click();
    await expect(nameButton).toHaveAttribute("aria-expanded", "true");
    expect(await overflows()).toBe(false);

    // The stepper sits on its own row below the name.
    const stepper = main.getByRole("textbox", { name: `Grams of ${name}` });
    const nameBox = await nameButton.boundingBox();
    const stepperBox = await stepper.boundingBox();
    expect(nameBox).not.toBeNull();
    expect(stepperBox).not.toBeNull();
    expect(stepperBox!.y).toBeGreaterThanOrEqual(nameBox!.y + nameBox!.height);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);

    // The food log: two lines, and the item sheet shows the whole name.
    await page.getByRole("button", { name: "SAVE TO LOG" }).click();
    await expect(page).toHaveURL(/\/food\?date=/);
    const logged = page.getByRole("button", { name: `${name} 350 g` });
    await expect(logged).toBeVisible();
    await logged.click();
    await expect(
      page
        .getByRole("dialog", { name })
        .getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  });
});

/** A UTC date n days before today (the e2e user's day starts at 00:00 UTC). */
function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
}

test("move a meal to another day", async ({ page }) => {
  // Days well before this week, so other specs' "today" totals don't move.
  const from = daysAgo(20);
  const to = daysAgo(21);
  const name = `Moved soup ${Date.now()}`;

  await page.goto(`/food/new/confirm?source=manual&date=${from}`);
  const main = page.getByRole("main");
  await visible(main.getByLabel("ITEM", { exact: true })).fill(name);
  await visible(main.getByLabel("AMOUNT G")).fill("300");
  await visible(main.getByLabel("KCAL", { exact: true })).fill("240");
  await visible(main.getByLabel("PROTEIN G")).fill("12");
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "SAVE TO LOG" }).click();
  await expect(page).toHaveURL(`/food?date=${from}`);
  await expect(
    page.getByRole("button", { name: `${name} 300 g` }),
  ).toBeVisible();

  const card = page.getByRole("region").filter({ hasText: name });
  await card.getByRole("button", { name: /^Change the date of / }).click();
  const sheet = page.getByRole("dialog");
  await visible(sheet.getByLabel("Date", { exact: true })).fill(to);
  await sheet.getByRole("button", { name: "Move" }).click();

  // The log opens the new day, with the meal in its totals.
  await expect(page).toHaveURL(`/food?date=${to}`);
  await expect(
    page.getByRole("button", { name: `${name} 300 g` }),
  ).toBeVisible();
  await page.goto(`/food?date=${from}`);
  await expect(page.getByRole("button", { name: `${name} 300 g` })).toHaveCount(
    0,
  );
});
