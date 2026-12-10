import { expect, type Locator, type Page, test } from "@playwright/test";

import {
  deleteLifeItems,
  deleteLifeTasks,
  insertLifeProject,
  insertLifeTasks,
} from "./db-cleanup";
import { skipTop3Prompt } from "./life-top3";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Long-press and drag a task to a new place (with Undo), and Move up / Move down.
const PREFIX = "E2E reorder";

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ context, baseURL }) => {
  await skipTop3Prompt(context, baseURL);
});

test.afterAll(async () => {
  await deleteLifeTasks(PREFIX);
  await deleteLifeItems(PREFIX);
});

/** A project with three Next tasks, added one at a time so their order is A, B, C. */
async function projectWithTasks(what: string) {
  const stamp = `${PREFIX} ${what} ${Date.now()}`;
  const projectId = await insertLifeProject(stamp);
  const titles = ["A", "B", "C"].map((letter) => `${stamp} ${letter}`);
  for (const title of titles)
    await insertLifeTasks([{ title, list: "next", project_id: projectId }]);
  return { projectId, titles };
}

function rows(page: Page): Locator {
  return page
    .getByRole("region", { name: "Next · 3" })
    .getByRole("button", { name: /^Open: / });
}

/** Waits for a server action (a POST with the Next-Action header) to come back. */
function savedReorder(page: Page) {
  return page.waitForResponse(
    (r) =>
      r.request().method() === "POST" &&
      r.request().headers()["next-action"] !== undefined &&
      r.ok(),
  );
}

/** Holds the mouse on a row past the long press, then drags it above another row. */
async function dragAbove(page: Page, row: Locator, target: Locator) {
  const from = await row.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("rows not on screen");
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(450);
  await page.mouse.move(from.x + 40, to.y + 2, { steps: 12 });
  await page.mouse.move(from.x + 40, to.y + 1, { steps: 2 });
  await page.mouse.up();
}

test("long-press and drag a task to the top, then Undo", async ({ page }) => {
  const { projectId, titles } = await projectWithTasks("drag");
  const [a, b, c] = titles as [string, string, string];

  await page.goto(`/life/projects/${projectId}`);
  await expect(rows(page)).toHaveText([
    new RegExp(a),
    new RegExp(b),
    new RegExp(c),
  ]);

  // A slow save: the new order must show before it comes back.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**/life/projects/${projectId}`, async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  const saved = savedReorder(page);
  await dragAbove(
    page,
    page.getByRole("button", { name: `Open: ${c}` }),
    page.getByRole("button", { name: `Open: ${a}` }),
  );
  await expect(rows(page)).toHaveText([
    new RegExp(c),
    new RegExp(a),
    new RegExp(b),
  ]);
  release();
  await saved;
  await page.unroute(`**/life/projects/${projectId}`);
  // The drag didn't open the task sheet.
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Saved: still in the new order after a reload.
  await page.reload();
  await expect(rows(page)).toHaveText([
    new RegExp(c),
    new RegExp(a),
    new RegExp(b),
  ]);

  // Undo puts the old order back.
  const again = savedReorder(page);
  await dragAbove(
    page,
    page.getByRole("button", { name: `Open: ${b}` }),
    page.getByRole("button", { name: `Open: ${c}` }),
  );
  await again;
  await expect(rows(page)).toHaveText([
    new RegExp(b),
    new RegExp(c),
    new RegExp(a),
  ]);
  const toast = page.getByRole("status").filter({ hasText: `Moved: ${b}` });
  const undone = savedReorder(page);
  await toast.getByRole("button", { name: "Undo" }).click();
  await undone;
  await expect(rows(page)).toHaveText([
    new RegExp(c),
    new RegExp(a),
    new RegExp(b),
  ]);
});

test("Move up and Move down in the task sheet", async ({ page }) => {
  const { projectId, titles } = await projectWithTasks("sheet");
  const [a, b, c] = titles as [string, string, string];

  await page.goto(`/life/projects/${projectId}`);
  await page.getByRole("button", { name: `Open: ${c}` }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("button", { name: "Move down" })).toBeDisabled();

  const saved = savedReorder(page);
  await sheet.getByRole("button", { name: "Move up" }).click();
  await saved;
  await expect(
    sheet.getByRole("status").filter({ hasText: "Moved to 2 of 3 in Next." }),
  ).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(rows(page)).toHaveText([
    new RegExp(a),
    new RegExp(c),
    new RegExp(b),
  ]);

  // Next, grouped by project: the same order, and Move down from there.
  await page.goto("/life/lists/next");
  const group = page.getByRole("region", {
    name: new RegExp(`${PREFIX} sheet`),
  });
  await group.getByRole("button", { name: `Open: ${a}` }).click();
  const down = savedReorder(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Move down" })
    .click();
  await down;
  await page.keyboard.press("Escape");
  await expect(group.getByRole("button", { name: /^Open: / })).toHaveText([
    new RegExp(c),
    new RegExp(a),
    new RegExp(b),
  ]);
});
