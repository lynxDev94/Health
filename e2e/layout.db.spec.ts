import { type Page, expect, test } from "@playwright/test";

// The narrowest phone we design for (iPhone SE / mini): nothing may scroll sideways and
// labels stay on one line (values truncate instead).
test.use({ viewport: { width: 375, height: 812 } });

const SCREENS = [
  "/",
  "/calendar",
  "/calendar/month",
  "/calendar/template",
  "/habits",
  "/train",
  "/food",
  "/food/new",
  "/body",
  "/settings",
] as const;

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Lines an inline element's text takes up. */
async function lineCount(page: Page, selector: string): Promise<number[]> {
  return page
    .locator(selector)
    .evaluateAll((elements) =>
      elements.map((el) => el.getClientRects().length),
    );
}

for (const path of SCREENS) {
  test(`${path} fits 375px`, async ({ page }, testInfo) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expectNoSidewaysScroll(page);
    // Written to test-results/ (uploaded by CI) for a visual check of every screen.
    const file = testInfo.outputPath("375.png");
    await page.screenshot({ path: file, fullPage: true });
    await testInfo.attach("375px", { path: file, contentType: "image/png" });
  });
}

test("Settings row labels stay on one line", async ({ page }) => {
  await page.goto("/settings");
  // Wait for the summaries (they stream in and are the long part).
  await expect(page.getByRole("link", { name: /^Body & goals/ })).toBeVisible();
  const lines = await lineCount(page, "main a[href] > span:first-child");
  expect(lines.length).toBeGreaterThan(0);
  for (const count of lines) expect(count).toBe(1);
});

test("Today's header stays on one line", async ({ page }) => {
  await page.goto("/");
  const header = page.locator("main > header").first();
  await expect(header).toContainText(/Week \d+/);
  const box = await header.boundingBox();
  // One row: the 44px settings button sets the height.
  expect(box?.height ?? 0).toBeLessThanOrEqual(48);
});

test("the swap list fits 375px with a verdict on every row", async ({
  page,
}) => {
  await page.goto("/calendar");
  const swap = page.getByRole("link", { name: /^Swap / }).first();
  await swap.click();
  await expect(page).toHaveURL(/\/calendar\/swap\//);
  const rows = page
    .getByRole("group", { name: "INSTEAD, DO" })
    .locator(":scope > ul > li");
  await expect(rows.first()).toBeVisible();
  for (const row of await rows.all()) {
    await expect(row).toContainText(
      /Looks good|OK with one change|Not recommended|Not possible/,
    );
  }
  await expectNoSidewaysScroll(page);
});
