import { expect, type Page, test } from "@playwright/test";

import {
  clearLifeInbox,
  deleteLifeTasks,
  insertLifeTasks,
  revokeCaptureTokens,
} from "./db-cleanup";
import { skipTop3Prompt } from "./life-top3";
import { visible } from "./visible";

// Focus opens "Pick today's 3" by itself once a day; not what these specs test.
test.beforeEach(async ({ context, baseURL }) => {
  await skipTop3Prompt(context, baseURL);
});

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
const PREFIX = "E2E capture";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await clearLifeInbox();
});

test.afterAll(async () => {
  await deleteLifeTasks(PREFIX);
  await revokeCaptureTokens();
});

function unique(what: string) {
  return `${PREFIX} ${what} ${Date.now()}`;
}

async function clickAndSave(page: Page, click: () => Promise<void>) {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    click(),
  ]);
}

test("capture can add to Focus with a due date", async ({ page }) => {
  const title = unique("focus");

  await page.goto("/life");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name: "Capture" })
    .click();
  const sheet = page.getByRole("dialog", { name: "Capture" });
  await sheet.getByRole("textbox", { name: "New item" }).fill(title);
  await sheet.getByRole("button", { name: "Focus" }).click();
  await expect(sheet.getByRole("button", { name: "Focus" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await visible(sheet.getByLabel("Due date")).fill("2020-01-01");
  await clickAndSave(page, () =>
    sheet.getByRole("textbox", { name: "New item" }).press("Enter"),
  );
  await expect(visible(sheet.getByText(title))).toBeVisible();
  // The options reset for the next item.
  await expect(sheet.getByRole("button", { name: "Focus" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await sheet.getByRole("button", { name: "Close" }).click();

  // All rows: other specs' tasks on Focus may fill the first five.
  await page.goto("/life?all=1");
  const also = page.getByRole("region", { name: /^also starred/i });
  await expect(
    also.getByRole("button", { name: `Open: ${title}` }),
  ).toBeVisible();
  await expect(visible(also.getByText(/overdue since/))).toBeVisible();
});

/** Taps the kind's label, as a user does (the radio itself is visually hidden). */
async function pickKind(page: Page, name: RegExp) {
  const radio = page.getByRole("radio", { name });
  await visible(page.locator("label")).filter({ has: radio }).click();
  await expect(radio).toBeChecked();
}

test("processing the inbox one by one", async ({ page }) => {
  await clearLifeInbox();
  const first = unique("first");
  const renamed = `${first} renamed`;
  const second = unique("second");
  const third = unique("third");
  // Inserted one by one so they're processed in this order (oldest first).
  await insertLifeTasks([{ title: first, list: "inbox" }]);
  await insertLifeTasks([{ title: second, list: "inbox" }]);
  await insertLifeTasks([{ title: third, list: "inbox" }]);

  // Saves run behind the next item: count them, so the checks below see all three.
  let saves = 0;
  page.on("response", (response) => {
    if (response.request().method() === "POST" && response.ok()) saves += 1;
  });

  await page.goto("/life/lists/inbox");
  await page.getByRole("link", { name: "Process one by one" }).click();
  await expect(page).toHaveURL(/\/life\/lists\/inbox\/process$/);

  // 1: renamed into a Next action.
  await expect(visible(page.getByText("Process 1/3"))).toBeVisible();
  const item = page.getByRole("textbox", { name: "ITEM" });
  await expect(item).toHaveValue(first);
  await item.fill(renamed);
  await pickKind(page, /^Next action/);
  await page.getByRole("button", { name: "Save, next item" }).click();

  // 2: done right away.
  await expect(visible(page.getByText("Process 2/3"))).toBeVisible();
  await expect(item).toHaveValue(second);
  await pickKind(page, /^Do it now/);
  await page.getByRole("button", { name: "Done, next item" }).click();

  // 3: waiting for someone.
  await expect(visible(page.getByText("Process 3/3"))).toBeVisible();
  await expect(item).toHaveValue(third);
  await pickKind(page, /^Waiting for/);
  await page.getByRole("textbox", { name: "WAITING FOR" }).fill("Mechanic");
  await page.getByRole("button", { name: "Save, next item" }).click();

  await expect(visible(page.getByText("Inbox zero"))).toBeVisible();
  await expect.poll(() => saves).toBeGreaterThanOrEqual(3);

  await page.goto("/life/lists/next");
  await expect(
    page.getByRole("button", { name: `Open: ${renamed}` }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: `Open: ${second}` }),
  ).toHaveCount(0);

  await page.goto("/life/lists/waiting");
  const row = page.getByRole("button", { name: `Open: ${third}` });
  await expect(row).toBeVisible();
  await expect(row).toHaveAccessibleDescription(/Mechanic · today/);
});

test("a capture token lets the Shortcut add to the inbox until it's revoked", async ({
  page,
  request,
}) => {
  const title = unique("siri");

  await page.goto("/settings");
  await page.getByRole("link", { name: /iPhone capture/ }).click();
  await expect(page).toHaveURL(/\/settings\/capture$/);
  await page.getByRole("textbox", { name: "DEVICE NAME" }).fill("E2E phone");
  await clickAndSave(page, () =>
    page.getByRole("button", { name: "Make token" }).click(),
  );
  const token = await page
    .getByRole("textbox", { name: "YOUR NEW TOKEN" })
    .inputValue();
  expect(token).toMatch(/^lc_[A-Za-z0-9_-]{43}$/);

  const post = (authorization: string | null, data: unknown) =>
    request.post("/hooks/life/inbox", {
      headers: authorization ? { Authorization: authorization } : {},
      data,
      maxRedirects: 0,
    });

  expect((await post(`Bearer ${token}`, { title })).status()).toBe(201);
  expect((await post(null, { title })).status()).toBe(401);
  expect((await post(`Bearer lc_${"x".repeat(43)}`, { title })).status()).toBe(
    401,
  );
  expect((await post(`Bearer ${token}`, { title: "" })).status()).toBe(400);
  expect(
    (
      await post(`Bearer ${token}`, { title, notes: "x".repeat(7000) })
    ).status(),
  ).toBe(413);

  await page.goto("/life/lists/inbox");
  await expect(
    page.getByRole("button", { name: `Open: ${title}` }),
  ).toBeVisible();

  // Revoked, the same token stops working, with the same answer as a wrong one.
  await page.goto("/settings/capture");
  // Earlier runs' tokens are revoked by the cleanup, so this run's is the only active one.
  await page
    .getByRole("button", { name: "Revoke E2E phone", exact: true })
    .click();
  const confirm = page.getByRole("button", {
    name: "Confirm revoke E2E phone",
  });
  await expect(confirm).toBeFocused();
  await clickAndSave(page, () => confirm.click());
  await expect(
    page.getByRole("button", { name: "Revoke E2E phone", exact: true }),
  ).toHaveCount(0);
  expect((await post(`Bearer ${token}`, { title })).status()).toBe(401);
});
