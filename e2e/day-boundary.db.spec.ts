import { type Page, type Request, expect, test } from "@playwright/test";

import { skipTop3Prompt } from "./life-top3";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// The Home Screen app left open past midnight: coming back (focus or a visibility
// change) on a new day reloads the server data, so "today" isn't yesterday.

test.beforeEach(async ({ context, baseURL }) => {
  await skipTop3Prompt(context, baseURL);
});

/** A server refresh of the page on screen (not a prefetch of another one). */
function isRefresh(request: Request): boolean {
  const headers = request.headers();
  return headers["rsc"] === "1" && headers["next-router-prefetch"] !== "1";
}

async function expectRefreshOnNewDay(
  page: Page,
  comeBack: () => Promise<unknown>,
) {
  // The browser's clock moves to tomorrow; the user's day (UTC) is then a new one.
  await page.clock.setFixedTime(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const refreshed = page.waitForRequest(isRefresh);
  await comeBack();
  await refreshed;
}

test("Today refreshes when focused on a new day", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "HABITS THIS WEEK" }),
  ).toBeVisible();
  await expectRefreshOnNewDay(page, () =>
    page.evaluate(() => window.dispatchEvent(new Event("focus"))),
  );
});

test("Life Focus refreshes when shown again on a new day", async ({ page }) => {
  await page.goto("/life");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectRefreshOnNewDay(page, () =>
    page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))),
  );
});
