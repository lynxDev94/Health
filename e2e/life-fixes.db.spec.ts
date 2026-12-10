import { expect, type Locator, type Page, test } from "@playwright/test";

import {
  deleteLifeItems,
  deleteLifeTasks,
  insertLifeProject,
  insertLifeTasks,
} from "./db-cleanup";
import { skipTop3Prompt } from "./life-top3";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Project options and delete with Undo, project notes, swipe Done/Delete, checklists.
const PREFIX = "E2E fixes";

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ context, baseURL }) => {
  await skipTop3Prompt(context, baseURL);
});

test.afterAll(async () => {
  await deleteLifeTasks(PREFIX);
  await deleteLifeItems(PREFIX);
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

function toast(page: Page, text: string): Locator {
  return page.getByRole("status").filter({ hasText: text });
}

test("Project page: a visible Options button, notes in Markdown edited in place, rename and status", async ({
  page,
}) => {
  const name = unique("notes project");
  const renamed = `${name} renamed`;
  const id = await insertLifeProject(name);

  await page.goto(`/life/projects/${id}`);
  const options = page.getByRole("link", { name: "Project options" });
  await expect(options).toHaveText("Options");

  await page.getByRole("button", { name: "Add notes" }).click();
  const notes = page.getByRole("textbox", { name: "Project notes" });
  await notes.fill(
    "## Plan\n\n- **Photos** first\n- [Listing site](https://example.com)",
  );
  await clickAndSave(page, () =>
    page.getByRole("button", { name: "Save notes" }).click(),
  );
  const shown = page.getByRole("region", { name: "Project notes" });
  await expect(shown.getByRole("heading", { name: "Plan" })).toBeVisible();
  await expect(
    shown.getByRole("link", { name: "Listing site" }),
  ).toHaveAttribute("href", "https://example.com");
  await expect(visible(shown.locator("strong"))).toHaveText("Photos");

  // Edit again: the text box holds the Markdown; Cancel keeps it.
  await page.getByRole("button", { name: "Edit notes" }).click();
  await expect(notes).toHaveValue(/^## Plan/);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(shown.getByRole("heading", { name: "Plan" })).toBeVisible();

  // Options: rename and Someday; the notes stay (no notes field there).
  await options.click();
  await expect(page.getByRole("textbox", { name: "NOTES" })).toHaveCount(0);
  await page.getByRole("textbox", { name: "NAME", exact: true }).fill(renamed);
  const someday = page.getByRole("radio", { name: "Someday" });
  await visible(page.locator("label")).filter({ has: someday }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(new RegExp(`/life/projects/${id}$`));
  await expect(page.getByRole("heading", { name: renamed })).toBeVisible();
  await expect(
    visible(page.getByText("Someday", { exact: true })),
  ).toBeVisible();
  await expect(shown.getByRole("heading", { name: "Plan" })).toBeVisible();
});

test("Delete project with its tasks, then Undo brings both back", async ({
  page,
}) => {
  const name = unique("delete all");
  const task = unique("delete all task");
  const id = await insertLifeProject(name);
  await insertLifeTasks([{ title: task, list: "next", project_id: id }]);

  await page.goto(`/life/projects/${id}/edit`);
  await page.getByRole("button", { name: "Delete project" }).click();
  await clickAndSave(page, () =>
    page.getByRole("button", { name: "Delete its tasks too" }).click(),
  );
  await expect(page).toHaveURL(/\/life\/projects$/);
  await expect(page.getByRole("link", { name: new RegExp(name) })).toHaveCount(
    0,
  );

  await clickAndSave(page, () =>
    toast(page, `Deleted: ${name}`)
      .getByRole("button", { name: "Undo" })
      .click(),
  );
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(
    page.getByRole("button", { name: `Open: ${task}` }),
  ).toBeVisible();

  // Deleted for good this time: the task is gone from Next.
  await page.goto(`/life/projects/${id}/edit`);
  await page.getByRole("button", { name: "Delete project" }).click();
  await clickAndSave(page, () =>
    page.getByRole("button", { name: "Delete its tasks too" }).click(),
  );
  await expect(page).toHaveURL(/\/life\/projects$/);
  await page.goto("/life/lists/next");
  await expect(page.getByRole("button", { name: `Open: ${task}` })).toHaveCount(
    0,
  );
});

test("Delete project, keeping tasks: Inbox and Scheduled go to Next, Waiting stays; Undo puts them back", async ({
  page,
}) => {
  const name = unique("keep");
  const inbox = unique("keep inbox");
  const scheduled = unique("keep scheduled");
  const waiting = unique("keep waiting");
  const id = await insertLifeProject(name);
  await insertLifeTasks([
    { title: inbox, list: "inbox", project_id: id },
    {
      title: scheduled,
      list: "scheduled",
      show_from: "2099-01-01",
      project_id: id,
    },
    { title: waiting, list: "waiting", waiting_for: "Ana", project_id: id },
  ]);

  async function deleteKeepingTasks() {
    await page.goto(`/life/projects/${id}/edit`);
    await page.getByRole("button", { name: "Delete project" }).click();
    await clickAndSave(page, () =>
      page
        .getByRole("button", {
          name: "Keep tasks (move them to Next without a project)",
        })
        .click(),
    );
    await expect(page).toHaveURL(/\/life\/projects$/);
  }

  // Undo right away: back in the project, each in its own list.
  await deleteKeepingTasks();
  await clickAndSave(page, () =>
    toast(page, `Deleted: ${name}`)
      .getByRole("button", { name: "Undo" })
      .click(),
  );
  await page.goto(`/life/projects/${id}`);
  for (const [section, title] of [
    [/^Inbox/, inbox],
    [/^Scheduled/, scheduled],
    [/^Waiting/, waiting],
  ] as const) {
    await expect(
      page
        .getByRole("region", { name: section })
        .getByRole("button", { name: `Open: ${title}` }),
    ).toBeVisible();
  }

  // For good: Inbox and Scheduled are in Next without a project; Waiting stays.
  await deleteKeepingTasks();
  await page.goto("/life/lists/next");
  for (const title of [inbox, scheduled]) {
    const row = page.getByRole("button", { name: `Open: ${title}` });
    await expect(row).toBeVisible();
    await expect(row).not.toHaveAccessibleDescription(new RegExp(name));
  }
  await page.goto("/life/lists/waiting");
  await expect(
    page.getByRole("button", { name: `Open: ${waiting}` }),
  ).toBeVisible();
});

/** Drags a task row to the left, like a finger swipe. */
async function swipeLeft(page: Page, title: string) {
  const box = await page
    .getByRole("button", { name: `Open: ${title}` })
    .boundingBox();
  if (!box) throw new Error(`No row for ${title}`);
  const y = box.y + box.height / 2;
  const x = box.x + box.width - 10;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 10; step++)
    await page.mouse.move(x - step * 20, y);
  await page.mouse.up();
}

function rowOf(page: Page, title: string): Locator {
  return page
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: `Open: ${title}` }) });
}

test("Swipe a task row: Delete with Undo, and Done", async ({ page }) => {
  const first = unique("swipe delete");
  const second = unique("swipe done");
  await insertLifeTasks([
    { title: first, list: "next" },
    { title: second, list: "next" },
  ]);
  await page.goto("/life/lists/next");

  await swipeLeft(page, first);
  await clickAndSave(page, () =>
    rowOf(page, first)
      .getByRole("button", { name: "Delete", exact: true })
      .click(),
  );
  await expect(
    page.getByRole("button", { name: `Open: ${first}` }),
  ).toHaveCount(0);
  await clickAndSave(page, () =>
    toast(page, `Deleted: ${first}`)
      .getByRole("button", { name: "Undo" })
      .click(),
  );
  await expect(
    page.getByRole("button", { name: `Open: ${first}` }),
  ).toBeVisible();

  await swipeLeft(page, second);
  await clickAndSave(page, () =>
    rowOf(page, second)
      .getByRole("button", { name: "Done", exact: true })
      .click(),
  );
  await expect(toast(page, `Done: ${second}`)).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: `Open: ${second}` }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: `Open: ${first}` }),
  ).toBeVisible();
});

test("Checklist: add, tick, reorder and delete items; the row shows progress; the next copy of a repeating task starts unticked", async ({
  page,
}) => {
  const title = unique("checklist");
  await insertLifeTasks([{ title, list: "next", repeat_kind: "daily" }]);
  await page.goto("/life/lists/next");

  await page.getByRole("button", { name: `Open: ${title}` }).click();
  const sheet = page.getByRole("dialog", { name: "Task" });
  const add = sheet.getByRole("textbox", { name: "Add a checklist item" });
  for (const item of ["one", "two", "three"]) {
    await add.fill(item);
    await clickAndSave(page, () => add.press("Enter"));
    await expect(
      sheet.getByRole("checkbox", { name: `Done: ${item}` }),
    ).toBeVisible();
  }

  await clickAndSave(page, () =>
    sheet.getByRole("checkbox", { name: "Done: one" }).check(),
  );
  await sheet.getByRole("button", { name: "Reorder" }).click();
  for (let i = 0; i < 2; i++)
    await clickAndSave(page, () =>
      sheet.getByRole("button", { name: "Move up: three" }).click(),
    );
  await sheet.getByRole("button", { name: "Done reordering" }).click();
  await clickAndSave(page, () =>
    sheet.getByRole("button", { name: "Delete item: two" }).click(),
  );
  await sheet.getByRole("button", { name: "Close" }).click();

  const row = page.getByRole("button", { name: `Open: ${title}` });
  await expect(row).toHaveAccessibleDescription(/Checklist 1 of 2/);

  // Saved as shown: order, tick, and the deleted item gone.
  await page.reload();
  await row.click();
  const boxes = sheet.getByRole("checkbox");
  await expect(boxes).toHaveCount(2);
  await expect(boxes.nth(0)).toHaveAccessibleName("Done: three");
  await expect(boxes.nth(1)).toHaveAccessibleName("Done: one");
  await expect(boxes.nth(1)).toBeChecked();
  await sheet.getByRole("button", { name: "Close" }).click();

  // Done without ticking everything: tomorrow's copy has the list, unticked.
  await clickAndSave(page, () =>
    page.getByRole("button", { name: `Complete: ${title}` }).click(),
  );
  await page.goto("/life/lists/scheduled");
  const copy = page.getByRole("button", { name: `Open: ${title}` });
  await expect(copy).toHaveAccessibleDescription(/Checklist 0 of 2/);
  await copy.click();
  await expect(boxes.nth(0)).toHaveAccessibleName("Done: three");
  await expect(boxes.nth(0)).not.toBeChecked();
  await expect(boxes.nth(1)).not.toBeChecked();
});
