import { expect, type Page, test } from "@playwright/test";

import {
  clearLifeInbox,
  deleteLifeItems,
  deleteLifeTasks,
  insertLifeTasks,
} from "./db-cleanup";
import { skipTop3Prompt } from "./life-top3";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Scheduled needs a later day (task sheet and inbox processing); Convert to note + Undo.
const PREFIX = "E2E schedule";
const SCHEDULE_ERROR = "Pick a future date to schedule";

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ context, baseURL }) => {
  await skipTop3Prompt(context, baseURL);
  // The native date popup isn't part of the page: keep it closed in tests.
  await context.addInitScript(() => {
    HTMLInputElement.prototype.showPicker = () => {};
  });
});

test.afterAll(async () => {
  await deleteLifeTasks(PREFIX);
  await deleteLifeItems(PREFIX);
});

function unique(what: string) {
  return `${PREFIX} ${what} ${Date.now()}`;
}

async function clickAndSave(page: Page, click: () => Promise<void>) {
  await Promise.all([
    page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        r.request().headers()["next-action"] !== undefined &&
        r.ok(),
    ),
    click(),
  ]);
}

test("task sheet: Scheduled needs a later day, or the list stays as it was", async ({
  page,
}) => {
  const title = unique("sheet");
  await insertLifeTasks([{ title, list: "next" }]);

  await page.goto("/life/lists/next");
  await page.getByRole("button", { name: `Open: ${title}` }).click();
  const sheet = page.getByRole("dialog", { name: "Task" });
  const list = sheet.getByRole("combobox", { name: "List" });
  const showFrom = visible(sheet.getByLabel("Show from"));

  // Scheduled fills in tomorrow at once.
  await list.selectOption("scheduled");
  await expect(showFrom).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);

  // No day: back to Next, with the message.
  await sheet.getByRole("button", { name: "Clear date" }).click();
  await expect(sheet.getByRole("alert")).toHaveText(SCHEDULE_ERROR);
  await expect(list).toHaveValue("next");

  // A past day: the same.
  await list.selectOption("scheduled");
  await showFrom.fill("2020-01-01");
  await expect(sheet.getByRole("alert")).toHaveText(SCHEDULE_ERROR);
  await expect(list).toHaveValue("next");

  // A later day schedules it.
  await list.selectOption("scheduled");
  await showFrom.fill("2099-01-05");
  await clickAndSave(page, () =>
    sheet.getByRole("button", { name: "Done", exact: true }).click(),
  );
  await page.goto("/life/lists/scheduled");
  await expect(
    visible(
      page.getByText("Hidden until their date, then they show up in Next."),
    ),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "January 2099" })
      .getByRole("button", { name: `Open: ${title}` }),
  ).toBeVisible();
});

test("task sheet: a Scheduled task whose day has come still saves as it is", async ({
  page,
}) => {
  const title = unique("arrived");
  await insertLifeTasks([
    { title, list: "scheduled", show_from: "2020-01-01" },
  ]);

  await page.goto("/life/lists/next");
  await page.getByRole("button", { name: `Open: ${title}` }).click();
  const sheet = page.getByRole("dialog", { name: "Task" });
  await clickAndSave(page, () =>
    sheet.getByRole("button", { name: "Done", exact: true }).click(),
  );
  await expect(sheet).toBeHidden();
  await expect(
    page.getByRole("button", { name: `Open: ${title}` }),
  ).toBeVisible();
});

test("inbox processing: Schedule needs a later day before it saves", async ({
  page,
}) => {
  await clearLifeInbox();
  const title = unique("inbox");
  await insertLifeTasks([{ title, list: "inbox" }]);

  await page.goto("/life/lists/inbox/process");
  const radio = page.getByRole("radio", { name: /^Schedule/ });
  await visible(page.locator("label")).filter({ has: radio }).click();
  await expect(radio).toBeChecked();
  const showFrom = visible(page.getByLabel("SHOW FROM", { exact: true }));
  await expect(showFrom).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);

  await showFrom.fill("2020-01-01");
  await expect(visible(page.getByText(SCHEDULE_ERROR))).toBeVisible();
  await page.getByRole("button", { name: "Save, next item" }).click();
  // Nothing saved: still this item.
  await expect(page.getByRole("textbox", { name: "ITEM" })).toHaveValue(title);

  await showFrom.fill("2099-01-05");
  await clickAndSave(page, () =>
    page.getByRole("button", { name: "Save, next item" }).click(),
  );
  await expect(visible(page.getByText("Inbox zero"))).toBeVisible();
  await page.goto("/life/lists/scheduled");
  await expect(
    page.getByRole("button", { name: `Open: ${title}` }),
  ).toBeVisible();
});

test("Convert to note takes the notes and checklist; Undo brings the task back as it was", async ({
  page,
}) => {
  const title = unique("convert");
  await insertLifeTasks([{ title, list: "next", starred: true }]);

  await page.goto("/life/lists/next");
  await page.getByRole("button", { name: `Open: ${title}` }).click();
  const sheet = page.getByRole("dialog", { name: "Task" });
  await sheet.getByRole("textbox", { name: "Notes" }).fill("Pack light");
  const add = sheet.getByRole("textbox", { name: "Add a checklist item" });
  for (const item of ["Passport", "Charger"]) {
    await add.fill(item);
    await clickAndSave(page, () => add.press("Enter"));
  }
  await clickAndSave(page, () =>
    sheet.getByRole("checkbox", { name: "Done: Passport" }).check(),
  );

  await clickAndSave(page, () =>
    sheet.getByRole("button", { name: "Convert to note" }).click(),
  );
  const toast = page
    .getByRole("status")
    .filter({ hasText: `Converted to note: ${title}` });
  await expect(toast).toBeVisible();
  const row = page.getByRole("button", { name: `Open: ${title}` });
  await expect(row).toHaveCount(0);

  // Undo: the same task, still starred, with its checklist.
  await clickAndSave(page, () =>
    toast.getByRole("button", { name: "Undo" }).click(),
  );
  await expect(row).toBeVisible();
  await expect(row).toHaveAccessibleDescription(/Checklist 1 of 2/);
  await expect(
    page.getByRole("button", { name: `Remove from Focus: ${title}` }),
  ).toBeVisible();
  await page.goto("/life/notes");
  await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(
    0,
  );

  // For good this time: the note has the notes and the checklist.
  // Undo brought back the task as stored: the notes were never saved, so type them again.
  await page.goto("/life/lists/next");
  await page.getByRole("button", { name: `Open: ${title}` }).click();
  await sheet.getByRole("textbox", { name: "Notes" }).fill("Pack light");
  await clickAndSave(page, () =>
    sheet.getByRole("button", { name: "Convert to note" }).click(),
  );
  await page.goto("/life/notes");
  await page.getByRole("link", { name: new RegExp(title) }).click();
  const main = page.getByRole("main");
  await expect(visible(main.getByText("Pack light"))).toBeVisible();
  await expect(visible(main.getByText(/Passport/))).toBeVisible();
  await expect(visible(main.getByText(/Charger/))).toBeVisible();
});
