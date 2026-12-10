import { type Page, type TestInfo, expect, test } from "@playwright/test";

import { discardActiveSession, pickEmptyGymSession } from "./active-session";
import { skipTop3Prompt } from "./life-top3";
import { visible } from "./visible";

// Focus opens "Pick today's 3" by itself once a day; not what these specs test.
test.beforeEach(async ({ context, baseURL }) => {
  await skipTop3Prompt(context, baseURL);
});

/**
 * Every main screen at four sizes: the narrowest phone (iPhone SE / mini), iPad
 * portrait and landscape (touch) and a desktop (mouse). Nothing may scroll sideways,
 * and from md up the sidebar replaces the bottom nav and the content uses the width.
 * Each screen is saved as `<size>.png` in test-results/ (uploaded by CI) for a visual
 * check. The tablet sizes set hasTouch, but Chromium still reports a fine pointer, so
 * they render hover styles like a desktop (harmless for these shots).
 */
const VIEWPORTS = [
  { name: "375", width: 375, height: 812, kind: "phone" },
  { name: "820x1180", width: 820, height: 1180, kind: "tablet" },
  { name: "1180x820", width: 1180, height: 820, kind: "tablet" },
  { name: "1440x900", width: 1440, height: 900, kind: "desktop" },
] as const;
type Viewport = (typeof VIEWPORTS)[number];

const SCREENS = [
  "/",
  "/calendar",
  "/calendar/month",
  "/calendar/template",
  "/habits",
  "/habits/new",
  "/train",
  "/train/routines",
  "/food",
  "/food?view=trends&range=90",
  "/food/new",
  "/body",
  "/settings",
  "/settings/capture",
  "/coach",
  "/exercises/barbell-bench-press",
  "/train/follow-along",
  "/life",
  "/life/lists",
  "/life/lists/inbox/process",
  "/life/lists/next",
  "/life/lists/waiting",
  "/life/lists/scheduled",
  "/life/lists/someday",
  "/life/notes",
  "/life/projects",
  "/life/projects/new",
  "/life/review",
  "/life/lists/waiting?review=waiting",
  "/life/search?q=e2e",
  "/life/tags",
] as const;

const MD = 768;
const LG = 1024;

/** Phones keep the device emulation of the db project (Pixel 7); larger sizes don't. */
function applyViewport(viewport: Viewport) {
  const { width, height, kind } = viewport;
  if (kind === "phone") {
    test.use({ viewport: { width, height } });
    return;
  }
  test.use({
    viewport: { width, height },
    isMobile: false,
    hasTouch: kind === "tablet",
    deviceScaleFactor: 1,
  });
}

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function screenshot(page: Page, testInfo: TestInfo, name: string) {
  // Written to test-results/ (uploaded by CI).
  const file = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  await testInfo.attach(name, { path: file, contentType: "image/png" });
}

/** md up: one visible "Main" nav (the sidebar), on the left, with 44px targets. */
async function expectSidebar(page: Page, viewport: Viewport) {
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav).toHaveCount(1);
  const box = await nav.boundingBox();
  if (!box) throw new Error("Sidebar has no box");
  expect(box?.x).toBe(0);
  expect(box?.height).toBe(viewport.height);
  expect(box?.width ?? 0).toBeLessThan(viewport.width >= LG ? 260 : 100);
  for (const link of await nav.getByRole("link").all()) {
    const target = await link.boundingBox();
    expect(target?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(target?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  // Not a phone column in the middle of the page.
  const main = await visible(page.locator("main")).boundingBox();
  const room = viewport.width - (box?.width ?? 0);
  expect(main?.width ?? 0).toBeGreaterThanOrEqual(room * 0.6);
}

for (const viewport of VIEWPORTS) {
  test.describe(`${viewport.name}`, () => {
    applyViewport(viewport);

    for (const path of SCREENS) {
      test(`${path} fits ${viewport.name}`, async ({ page }, testInfo) => {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await expectNoSidewaysScroll(page);
        if (viewport.width >= MD) await expectSidebar(page, viewport);
        await screenshot(page, testInfo, viewport.name);
      });
    }

    if (viewport.width >= LG) {
      test("Today has two columns", async ({ page }) => {
        await page.goto("/");
        const calories = page.getByRole("region", {
          name: "Calories and protein",
        });
        const week = page.getByRole("region", { name: "Week progress" });
        await expect(week).toBeVisible();
        const left = await calories.boundingBox();
        const right = await week.boundingBox();
        expect(right?.x ?? 0).toBeGreaterThan(
          (left?.x ?? 0) + (left?.width ?? 0),
        );
      });
    }

    // Sessions need the user's one active-session slot: one at a time, discarded after.
    test.describe("workout screens", () => {
      test.describe.configure({ mode: "serial" });

      test("gym session", async ({ page }, testInfo) => {
        await discardActiveSession(page);
        await page.getByRole("button", { name: /^Gym/ }).click();
        await expect(page.getByRole("dialog", { name: "Gym" })).toBeVisible();
        await screenshot(page, testInfo, `${viewport.name}-picker`);
        await pickEmptyGymSession(page);
        for (const name of ["barbell bench press", "barbell full squat"]) {
          await page.getByRole("button", { name: "Add exercise" }).click();
          await page
            .getByRole("searchbox", { name: "Search exercises" })
            .fill(name);
          await page
            .getByRole("list", { name: "Search results" })
            .getByRole("button")
            .filter({ hasText: new RegExp(`^${name}`) })
            .first()
            .click();
          await expect(
            page.getByRole("heading", { level: 2, name }),
          ).toBeVisible();
        }
        await page.waitForLoadState("networkidle");
        await expectNoSidewaysScroll(page);
        await screenshot(page, testInfo, viewport.name);
        await discardActiveSession(page);
      });

      test("boxing timer", async ({ page }, testInfo) => {
        await discardActiveSession(page);
        await page
          .getByRole("region", { name: "START A WORKOUT" })
          .getByRole("link", { name: /^Shadowboxing/ })
          .click();
        await expect(page).toHaveURL(/\/train\/new\/boxing$/);
        await expect(
          page.getByRole("list", { name: "Round themes" }),
        ).toBeVisible();
        await expectNoSidewaysScroll(page);
        await screenshot(page, testInfo, `${viewport.name}-setup`);
        await page.getByRole("button", { name: /^START/i }).click();
        await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
        await expectNoSidewaysScroll(page);
        await screenshot(page, testInfo, viewport.name);
        // A running timer discards from its finish form.
        page.on("dialog", (dialog) => void dialog.accept());
        await page.getByRole("button", { name: "Finish early" }).click();
        await page.getByRole("button", { name: "Discard workout" }).click();
        await expect(page).toHaveURL(/\/train$/);
      });
    });
  });
}

test.describe("375 details", () => {
  applyViewport(VIEWPORTS[0]);

  test("Settings row labels stay on one line", async ({ page }) => {
    await page.goto("/settings");
    // Wait for the summaries (they stream in and are the long part).
    await expect(
      page.getByRole("link", { name: /^Body & goals/ }),
    ).toBeVisible();
    const lines = await visible(
      page.locator("main a[href] > span:first-child"),
    ).evaluateAll((elements) =>
      elements.map((el) => el.getClientRects().length),
    );
    expect(lines.length).toBeGreaterThan(0);
    for (const count of lines) expect(count).toBe(1);
  });

  test("Today's date and week line stays on one line", async ({ page }) => {
    await page.goto("/");
    const header = visible(page.locator("main > header")).first();
    await expect(header).toContainText(/Week \d+/);
    // Under the space title: the date on the left, "Week n · x of y sessions" right.
    const row = visible(
      page.locator("main > header > div:has(> time)"),
    ).first();
    const box = await row.boundingBox();
    expect(box?.height ?? 0).toBeLessThanOrEqual(32);
  });

  test("the swap list fits 375px with a verdict on every row", async ({
    page,
  }) => {
    await page.goto("/calendar");
    const swap = page.getByRole("link", { name: /^Swap / }).first();
    await swap.click();
    await expect(page).toHaveURL(/\/calendar\/swap\//);
    const rows = visible(
      page
        .getByRole("group", { name: "INSTEAD, DO" })
        .locator(":scope > ul > li"),
    );
    await expect(rows.first()).toBeVisible();
    for (const row of await rows.all()) {
      await expect(row).toContainText(
        /Looks good|OK with one change|Not recommended|Not possible/,
      );
    }
    await expectNoSidewaysScroll(page);
  });
});
