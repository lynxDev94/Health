import { expect, type Page, test } from "@playwright/test";

import {
  deleteLifeItems,
  deleteLifeTasks,
  insertLifeTasks,
} from "./db-cleanup";
import { skipTop3Prompt } from "./life-top3";
import { visible } from "./visible";

// Focus opens "Pick today's 3" by itself once a day; not what these specs test.
test.beforeEach(async ({ context, baseURL }) => {
  await skipTop3Prompt(context, baseURL);
});

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Tasks, projects and notes share a prefix; tags (no spaces allowed) another one.
const PREFIX = "E2E lists";
const TAG_PREFIX = "e2etag";

test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await deleteLifeTasks(PREFIX);
  await deleteLifeItems(PREFIX);
  await deleteLifeItems(TAG_PREFIX);
});

function unique(what: string) {
  return `${PREFIX} ${what} ${Date.now()}`;
}

/** Waits for the server action a click starts. */
async function clickAndSave(page: Page, click: () => Promise<void>) {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    click(),
  ]);
}

test("Next: the sheet edits a task, the star adds it to Focus, done has Undo", async ({
  page,
}) => {
  const title = unique("next");
  const renamed = `${title} renamed`;
  await insertLifeTasks([{ title, list: "next" }]);

  await page.goto("/life/lists/next");
  await page.getByRole("button", { name: `Open: ${title}` }).click();
  const sheet = page.getByRole("dialog", { name: "Task" });
  await sheet.getByRole("textbox", { name: "Title" }).fill(renamed);
  await clickAndSave(page, () =>
    sheet.getByRole("button", { name: "Done" }).click(),
  );
  await expect(sheet).toBeHidden();
  const main = page.getByRole("main");
  await expect(visible(main.getByText(renamed, { exact: true }))).toBeVisible();

  const star = page.getByRole("button", { name: `Add to Focus: ${renamed}` });
  await clickAndSave(page, () => star.click());
  await expect(
    page.getByRole("button", { name: `Remove from Focus: ${renamed}` }),
  ).toHaveAttribute("aria-pressed", "true");

  await clickAndSave(page, () =>
    page.getByRole("button", { name: `Complete: ${renamed}` }).click(),
  );
  const toast = page
    .getByRole("status")
    .filter({ hasText: `Done: ${renamed}` });
  await expect(toast).toBeVisible();
  await expect(visible(main.getByText(renamed, { exact: true }))).toHaveCount(
    0,
  );
  await clickAndSave(page, () =>
    toast.getByRole("button", { name: "Undo" }).click(),
  );
  await expect(visible(main.getByText(renamed, { exact: true }))).toBeVisible();

  // Starred, it's on Focus too (all rows: other specs' tasks may come first).
  await page.goto("/life?all=1");
  await expect(
    visible(
      page.getByRole("region", { name: /^also starred/i }).getByText(renamed),
    ),
  ).toBeVisible();
});

test("Next: a tag from the sheet filters the list, from the hub's By tag", async ({
  page,
}) => {
  const tagged = unique("tagged");
  const other = unique("untagged");
  const tag = `${TAG_PREFIX}${Date.now()}`;
  await insertLifeTasks([
    { title: tagged, list: "next" },
    { title: other, list: "next" },
  ]);

  await page.goto("/life/lists/next");
  await page.getByRole("button", { name: `Open: ${tagged}` }).click();
  const sheet = page.getByRole("dialog", { name: "Task" });
  await sheet.getByRole("textbox", { name: "New tag" }).fill(tag);
  await clickAndSave(page, () =>
    sheet.getByRole("button", { name: "Add tag" }).click(),
  );
  await expect(sheet.getByRole("checkbox", { name: `@${tag}` })).toBeChecked();
  await clickAndSave(page, () =>
    sheet.getByRole("button", { name: "Done" }).click(),
  );
  await expect(sheet).toBeHidden();

  await page.goto("/life/lists");
  await page.getByRole("link", { name: new RegExp(`^@${tag}`) }).click();
  await expect(page).toHaveURL(new RegExp(`tags=${tag}`));
  const main = page.getByRole("main");
  await expect(visible(main.getByText(tagged, { exact: true }))).toBeVisible();
  await expect(visible(main.getByText(other, { exact: true }))).toHaveCount(0);

  // Grouped by tag, the task sits under its tag.
  await page.getByRole("link", { name: "Tag", exact: true }).click();
  await expect(
    page.getByRole("region", { name: `@${tag}` }).getByRole("button", {
      name: `Open: ${tagged}`,
    }),
  ).toBeVisible();

  // The tag can be renamed and deleted on Tags.
  await page.goto("/life/tags");
  await page.getByRole("button", { name: `Delete @${tag}` }).click();
  await clickAndSave(page, () =>
    page.getByRole("button", { name: `Delete @${tag}` }).click(),
  );
  await expect(
    page.getByRole("button", { name: `Rename @${tag}` }),
  ).toHaveCount(0);
});

test("Someday → Next, with Undo", async ({ page }) => {
  const title = unique("someday");
  await insertLifeTasks([{ title, list: "someday" }]);

  await page.goto("/life/lists/someday");
  await clickAndSave(page, () =>
    page.getByRole("button", { name: `Make next: ${title}` }).click(),
  );
  const toast = page
    .getByRole("status")
    .filter({ hasText: `Moved to Next: ${title}` });
  await expect(toast).toBeVisible();
  const main = page.getByRole("main");
  await expect(visible(main.getByText(title, { exact: true }))).toHaveCount(0);

  await page.goto("/life/lists/next");
  await expect(visible(main.getByText(title, { exact: true }))).toBeVisible();
});

test("Waiting: Nudge shows when the follow-up is due and moves it on", async ({
  page,
}) => {
  const title = unique("waiting");
  await insertLifeTasks([
    {
      title,
      list: "waiting",
      waiting_for: "Mechanic",
      follow_up_date: "2020-01-01",
    },
  ]);
  // No share sheet in the test browser: Nudge only moves the follow-up date.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
  });

  await page.goto("/life/lists/waiting");
  const due = page.getByRole("region", { name: "Follow up today" });
  await clickAndSave(page, () =>
    due.getByRole("button", { name: `Nudge: ${title}` }).click(),
  );
  await expect(
    page.getByRole("status").filter({ hasText: `Nudged: ${title}` }),
  ).toBeVisible();
  const later = page.getByRole("region", { name: "Later" });
  await expect(
    later.getByRole("button", { name: `Open: ${title}` }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Nudge: ${title}` }),
  ).toHaveCount(0);
});

test("Scheduled: hidden until its day, then in Next", async ({ page }) => {
  const later = unique("later");
  const arrived = unique("arrived");
  await insertLifeTasks([
    { title: later, list: "scheduled", show_from: "2099-01-05" },
    { title: arrived, list: "scheduled", show_from: "2020-01-01" },
  ]);

  await page.goto("/life/lists/scheduled");
  await expect(
    page
      .getByRole("region", { name: "January 2099" })
      .getByRole("button", { name: `Open: ${later}` }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Open: ${arrived}` }),
  ).toHaveCount(0);

  await page.goto("/life/lists/next");
  await expect(
    page.getByRole("button", { name: `Open: ${arrived}` }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Open: ${later}` }),
  ).toHaveCount(0);
});

test("Projects: a new project warns until it has a next action", async ({
  page,
}) => {
  const name = unique("project");
  const task = unique("project task");

  await page.goto("/life/projects");
  await page.getByRole("link", { name: "New project" }).click();
  await page.getByRole("textbox", { name: "NAME", exact: true }).fill(name);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/life\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  const main = page.getByRole("main");
  await expect(visible(main.getByText("No next action"))).toBeVisible();

  const add = page.getByRole("textbox", { name: `Add task to ${name}` });
  await add.fill(task);
  await clickAndSave(page, () => add.press("Enter"));
  await expect(add).toHaveValue("");
  await expect(
    page
      .getByRole("region", { name: /^Next/ })
      .getByRole("button", { name: `Open: ${task}` }),
  ).toBeVisible();
  await expect(visible(main.getByText("No next action"))).toHaveCount(0);

  await page
    .getByRole("link", { name: "Projects", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("link", { name: new RegExp(name) }),
  ).toContainText("1 next");
});

test("Notes: write in Markdown, find it, delete with Undo", async ({
  page,
}) => {
  const title = unique("note");

  await page.goto("/life/notes");
  await page.getByRole("link", { name: "New note" }).click();
  await page.getByRole("textbox", { name: "TITLE", exact: true }).fill(title);
  await page
    .getByRole("textbox", { name: "NOTE", exact: true })
    .fill("# Measurements\n\n- Hallway **4.2 m**");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page).toHaveURL(/\/life\/notes\/[0-9a-f-]{36}$/);
  await expect(
    page.getByRole("heading", { name: "Measurements" }),
  ).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Hallway" }),
  ).toBeVisible();

  await page.goto(`/life/search?q=${encodeURIComponent(title)}`);
  await page.getByRole("link", { name: new RegExp(title) }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  await page.getByRole("link", { name: "Edit note" }).click();
  await clickAndSave(page, () =>
    page.getByRole("button", { name: "Delete note" }).click(),
  );
  await expect(page).toHaveURL(/\/life\/notes$/);
  const toast = page
    .getByRole("status")
    .filter({ hasText: `Deleted: ${title}` });
  await expect(toast).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(
    0,
  );
  await clickAndSave(page, () =>
    toast.getByRole("button", { name: "Undo" }).click(),
  );
  await expect(
    page.getByRole("link", { name: new RegExp(title) }),
  ).toBeVisible();
});
