import { expect, type Page, test } from "@playwright/test";

import {
  deleteLifeItems,
  deleteLifeTasks,
  insertLifeProject,
  insertLifeTasks,
} from "./db-cleanup";
import { skipTop3Prompt } from "./life-top3";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
const PREFIX = "E2E someday project";

test.beforeEach(async ({ context, baseURL }) => {
  await skipTop3Prompt(context, baseURL);
});

test.afterAll(async () => {
  await deleteLifeTasks(PREFIX);
  await deleteLifeItems(PREFIX);
});

/** The Next tile's count on the Lists hub. */
async function nextTileCount(page: Page): Promise<number> {
  await page.goto("/life/lists");
  const tile = visible(page.locator('main a[href="/life/lists/next"]'));
  const text = (await tile.textContent()) ?? "";
  return Number(text.match(/\d+/)?.[0]);
}

async function setStatus(page: Page, projectId: string, status: string) {
  await page.goto(`/life/projects/${projectId}/edit`);
  // The chip's input is sr-only: click its label, as people do.
  const form = page.getByRole("group", { name: "STATUS" });
  await visible(form.getByText(status, { exact: true })).click();
  await expect(form.getByRole("radio", { name: status })).toBeChecked();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/life/projects/${projectId}$`));
}

test("A Someday project's tasks leave Next and come back when it's active", async ({
  page,
}) => {
  const stamp = Date.now();
  const project = `${PREFIX} ${stamp}`;
  const tasks = [`${PREFIX} call ${stamp}`, `${PREFIX} draft ${stamp}`];
  const projectId = await insertLifeProject(project);
  await insertLifeTasks(
    tasks.map((title) => ({ title, list: "next", project_id: projectId })),
  );
  const main = page.getByRole("main");

  const before = await nextTileCount(page);
  await page.goto("/life/lists/next");
  for (const title of tasks)
    await expect(
      main.getByRole("button", { name: `Open: ${title}` }),
    ).toBeVisible();

  await setStatus(page, projectId, "Someday");
  await page.goto("/life/lists/next");
  for (const title of tasks)
    await expect(
      main.getByRole("button", { name: `Open: ${title}` }),
    ).toHaveCount(0);
  expect(await nextTileCount(page)).toBe(before - 2);

  await page.goto("/life/projects?status=someday");
  await expect(page.getByRole("link", { name: project })).toContainText(
    "Paused · 2 tasks",
  );

  await setStatus(page, projectId, "Active");
  await page.goto("/life/lists/next");
  for (const title of tasks)
    await expect(
      main.getByRole("button", { name: `Open: ${title}` }),
    ).toBeVisible();
  expect(await nextTileCount(page)).toBe(before);
});
