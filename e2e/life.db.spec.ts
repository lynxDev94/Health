import { expect, test } from "@playwright/test";

import { deleteLifeTasks, insertLifeTasks } from "./db-cleanup";
import { skipTop3Prompt } from "./life-top3";
import { visible } from "./visible";

// Focus opens "Pick today's 3" by itself once a day; not what these specs test.
test.beforeEach(async ({ context, baseURL }) => {
  await skipTop3Prompt(context, baseURL);
});

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Each test's tasks share a unique prefix and are deleted afterwards.
const PREFIX = "E2E life";

test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await deleteLifeTasks(PREFIX);
});

test("the title switches spaces, and the app reopens in the last one", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Switch space, current: Health" })
    .click();
  await page.getByRole("link", { name: /^Life/ }).click();

  await expect(page).toHaveURL(/\/life$/);
  // All rows: other specs' starred tasks may fill the first five.
  await page.goto("/life?all=1");
  await expect(page.getByRole("heading", { name: "TOP 3" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Focus" })).toBeVisible();
  await expect(nav.getByRole("button", { name: "Capture" })).toBeVisible();

  // Opening the app at its start page goes back to Life…
  await page.goto("/");
  await expect(page).toHaveURL(/\/life$/);
  // All rows: other specs' starred tasks may fill the first five.
  await page.goto("/life?all=1");

  // …until Health is picked again.
  await page
    .getByRole("button", { name: "Switch space, current: Life" })
    .click();
  await page.getByRole("link", { name: /^Health/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("button", { name: "Switch space, current: Health" }),
  ).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.find((cookie) => cookie.name === "space")?.value).toBe(
    "health",
  );
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
});

test("capture saves to the inbox and keeps the sheet open", async ({
  page,
}) => {
  const first = `${PREFIX} capture ${Date.now()}`;
  const second = `${first} again`;

  await page.goto("/life/lists");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name: "Capture" })
    .click();
  const sheet = page.getByRole("dialog", { name: "Capture" });
  const input = sheet.getByRole("textbox", { name: "New item" });

  await input.fill(first);
  await input.press("Enter");
  await expect(input).toHaveValue("");
  await expect(visible(sheet.getByText(first))).toBeVisible();
  // Still open for the next one.
  await input.fill(second);
  await input.press("Enter");
  await expect(visible(sheet.getByText(second))).toBeVisible();

  await sheet.getByRole("button", { name: "Close" }).click();
  await page.getByRole("link", { name: /Inbox · process/ }).click();
  await expect(page).toHaveURL(/\/life\/lists\/inbox$/);
  const main = page.getByRole("main");
  await expect(visible(main.getByText(first, { exact: true }))).toBeVisible();
  await expect(visible(main.getByText(second, { exact: true }))).toBeVisible();
});

test("Today's Focus card completes a task, with Undo", async ({ page }) => {
  const title = `${PREFIX} focus ${Date.now()}`;
  await insertLifeTasks([{ title, list: "next", starred: true }]);

  await page.goto("/");
  const card = page.getByRole("region", { name: /^focus today/i });
  await expect(visible(card.getByText(title))).toBeVisible();

  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    card.getByRole("button", { name: `Complete: ${title}` }).click(),
  ]);
  const toast = page.getByRole("status").filter({ hasText: `Done: ${title}` });
  await expect(toast).toBeVisible();
  await expect(visible(card.getByText(title))).toHaveCount(0);

  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    toast.getByRole("button", { name: "Undo" }).click(),
  ]);
  await expect(visible(card.getByText(title))).toBeVisible();

  // The card itself opens Life.
  await card.getByRole("link", { name: "Open Life" }).click();
  await expect(page).toHaveURL(/\/life$/);
  // All rows: other specs' starred tasks may fill the first five.
  await page.goto("/life?all=1");
  await expect(
    visible(
      page.getByRole("region", { name: /^also starred/i }).getByText(title),
    ),
  ).toBeVisible();
});

test.describe("tablet and desktop", () => {
  test.use({ viewport: { width: 1180, height: 820 }, isMobile: false });

  test("the sidebar's primary button follows the space", async ({ page }) => {
    await page.goto("/life/lists");
    const sidebar = page.getByRole("navigation", { name: "Main" });
    await expect(sidebar.getByRole("link", { name: "Add food" })).toHaveCount(
      0,
    );
    await sidebar.getByRole("button", { name: "Capture" }).click();
    await expect(page.getByRole("dialog", { name: "Capture" })).toBeVisible();
    await page.keyboard.press("Escape");

    await sidebar.getByRole("link", { name: "Today" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(sidebar.getByRole("link", { name: "Add food" })).toBeVisible();
  });
});
