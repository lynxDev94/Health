import { expect, type Page, test } from "@playwright/test";

import {
  clearLifeInbox,
  clearLifeTop3,
  deleteLifeTasks,
  insertLifeTasks,
} from "./db-cleanup";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Life L4: recurrence and picking today's top 3. No skipTop3Prompt here: the sheet
// opening by itself is part of what's tested.
const PREFIX = "E2E focus";

test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await deleteLifeTasks(PREFIX);
});

function unique(what: string) {
  return `${PREFIX} ${what} ${Date.now()}`;
}

/** Runs `click` and waits for the server action it sends. */
async function clickAndSave(page: Page, click: () => Promise<void>) {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    click(),
  ]);
}

test("a captured item, processed and set to repeat daily, comes back tomorrow when done", async ({
  page,
}) => {
  await clearLifeInbox();
  const title = unique("water plants");

  // Capture.
  await page.goto("/life/lists/inbox");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name: "Capture" })
    .click();
  const capture = page.getByRole("dialog", { name: "Capture" });
  await capture.getByRole("textbox", { name: "New item" }).fill(title);
  await clickAndSave(page, () =>
    capture.getByRole("textbox", { name: "New item" }).press("Enter"),
  );
  await capture.getByRole("button", { name: "Close" }).click();

  // Process into Next.
  await page.goto("/life/lists/inbox/process");
  await expect(page.getByRole("textbox", { name: "ITEM" })).toHaveValue(title);
  const next = page.getByRole("radio", { name: /^Next action/ });
  await visible(page.locator("label")).filter({ has: next }).click();
  await clickAndSave(page, () =>
    page.getByRole("button", { name: "Save, next item" }).click(),
  );
  await expect(visible(page.getByText("Inbox zero"))).toBeVisible();

  // Repeat daily.
  await page.goto("/life/lists/next");
  await page.getByRole("button", { name: `Open: ${title}` }).click();
  const sheet = page.getByRole("dialog", { name: "Task" });
  await sheet.getByRole("combobox", { name: "Repeat" }).selectOption("daily");
  await clickAndSave(page, () =>
    sheet.getByRole("button", { name: "Done" }).click(),
  );
  const row = page.getByRole("button", { name: `Open: ${title}` });
  await expect(row).toHaveAccessibleDescription(/Daily/);

  // Done, then Undo: the next copy goes again.
  await clickAndSave(page, () =>
    page.getByRole("button", { name: `Complete: ${title}` }).click(),
  );
  const toast = page.getByRole("status").filter({ hasText: `Done: ${title}` });
  await clickAndSave(page, () =>
    toast.getByRole("button", { name: "Undo" }).click(),
  );
  await page.reload();
  await expect(
    page.getByRole("button", { name: `Open: ${title}` }),
  ).toBeVisible();
  await page.goto("/life/lists/scheduled");
  await expect(
    page.getByRole("button", { name: `Open: ${title}` }),
  ).toHaveCount(0);

  // Done for real: tomorrow's copy waits in Scheduled, still repeating.
  await page.goto("/life/lists/next");
  await clickAndSave(page, () =>
    page.getByRole("button", { name: `Complete: ${title}` }).click(),
  );
  await page.goto("/life/lists/scheduled");
  const copy = page.getByRole("button", { name: `Open: ${title}` });
  await expect(copy).toHaveCount(1);
  await expect(copy).toHaveAccessibleDescription(/Daily/);
  await page.goto("/life/lists/next");
  await expect(
    page.getByRole("button", { name: `Open: ${title}` }),
  ).toHaveCount(0);
});

test("pick today's 3 in order, finish them, then pick more", async ({
  page,
}) => {
  await clearLifeTop3();
  const [first, second, third] = [
    unique("alpha"),
    unique("bravo"),
    unique("charlie"),
  ];
  await insertLifeTasks([
    ...[first, second, third].map((title) => ({
      title,
      list: "next",
      starred: true,
    })),
    // Left in Next for "Pick more?" (it only shows with something left to pick).
    { title: unique("delta"), list: "next", starred: false },
  ]);

  // The first Focus visit of the day without a top 3 opens the picker by itself.
  await page.goto("/life");
  const picker = page.getByRole("dialog", { name: "Pick today's 3" });
  await expect(picker).toBeVisible();

  // Dismissed, it stays closed for the rest of the day.
  await picker.getByRole("button", { name: "Close" }).click();
  await page.reload();
  await expect(
    visible(page.getByText("No top 3 for today yet.")),
  ).toBeVisible();
  await expect(picker).toBeHidden();
  await page.getByRole("button", { name: "Pick today's 3" }).click();
  await expect(picker).toBeVisible();

  for (const title of [second, first, third]) {
    await picker.getByRole("button", { name: new RegExp(`^${title}`) }).click();
  }
  await expect(
    picker.getByRole("button", { name: new RegExp(`^${second}.*number 1`) }),
  ).toHaveAttribute("aria-pressed", "true");
  await clickAndSave(page, () =>
    picker.getByRole("button", { name: "Set top 3 · 3 of 3" }).click(),
  );
  await expect(picker).toBeHidden();

  // The cards follow the tap order.
  const cards = visible(page.locator("ol > li"));
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toContainText(second);
  await expect(cards.nth(1)).toContainText(first);
  await expect(cards.nth(2)).toContainText(third);

  // With a top 3 set, it doesn't open again.
  await page.reload();
  await expect(visible(page.locator("ol > li"))).toHaveCount(3);
  await expect(picker).toBeHidden();

  for (const title of [second, first, third]) {
    await clickAndSave(page, () =>
      page.getByRole("button", { name: `Complete: ${title}` }).click(),
    );
  }
  await page.reload();
  await expect(visible(page.getByText("Top 3 done"))).toBeVisible();
  await page.getByRole("button", { name: "Pick more?" }).click();
  await expect(picker).toBeVisible();
});
