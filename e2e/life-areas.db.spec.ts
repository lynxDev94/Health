import { expect, type Locator, type Page, test } from "@playwright/test";

import {
  deleteLifeAreas,
  deleteLifeItems,
  insertLifeProject,
} from "./db-cleanup";
import { skipTop3Prompt } from "./life-top3";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Areas: create one, put projects in it, filter by its tile, reorder, delete with Undo.
const PREFIX = "E2E areas";
const AREA_PREFIX = "E2E A";

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ context, baseURL }) => {
  await skipTop3Prompt(context, baseURL);
});

test.beforeAll(async () => {
  await deleteLifeAreas(AREA_PREFIX);
});

test.afterAll(async () => {
  await deleteLifeItems(PREFIX);
  await deleteLifeAreas(AREA_PREFIX);
});

/** This test's project cards on Projects, in the order shown. */
function cards(page: Page, stamp: string): Locator {
  return page.getByRole("link", { name: new RegExp(stamp) });
}

/** Waits for a server action (a POST with the Next-Action header) to come back. */
function savedAction(page: Page) {
  return page.waitForResponse(
    (r) =>
      r.request().method() === "POST" &&
      r.request().headers()["next-action"] !== undefined &&
      r.ok(),
  );
}

/** Holds the mouse on a card past the long press, then drags it above another card. */
async function dragAbove(page: Page, row: Locator, target: Locator) {
  const from = await row.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error("cards not on screen");
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(450);
  await page.mouse.move(from.x + 40, to.y + 2, { steps: 12 });
  await page.mouse.move(from.x + 40, to.y + 1, { steps: 2 });
  await page.mouse.up();
}

async function putInArea(page: Page, projectId: string, area: string) {
  await page.goto(`/life/projects/${projectId}/edit`);
  // The chip's label (its radio is visually hidden).
  await visible(page.locator("label")).filter({ hasText: area }).click();
  await expect(page.getByRole("radio", { name: area })).toBeChecked();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(new RegExp(`/life/projects/${projectId}$`));
}

test("areas: create, fill, filter, reorder, delete with Undo", async ({
  page,
}) => {
  const id = String(Date.now()).slice(-6);
  const area = `${AREA_PREFIX} ${id}`;
  const stamp = `${PREFIX} ${id}`;
  const [one, two, loose] = [`${stamp} One`, `${stamp} Two`, `${stamp} Loose`];
  const oneId = await insertLifeProject(one);
  const twoId = await insertLifeProject(two);
  await insertLifeProject(loose);

  // New area (21b): name and colour; the new area's tile is selected.
  await page.goto("/life/projects");
  await page.getByRole("button", { name: "New area" }).click();
  const sheet = page.getByRole("dialog", { name: "New area" });
  await visible(sheet.getByLabel("NAME")).fill(area);
  await sheet.getByRole("radio", { name: "Pink" }).check();
  await sheet.getByRole("button", { name: "Create area" }).click();
  await expect(sheet).toBeHidden();
  const tile = page.getByRole("button", { name: new RegExp(`^${area}`) });
  await expect(tile).toHaveAttribute("aria-pressed", "true");

  // The same name again (other case) is refused.
  await page.getByRole("button", { name: "New area" }).click();
  await visible(sheet.getByLabel("NAME")).fill(area.toLowerCase());
  await sheet.getByRole("button", { name: "Create area" }).click();
  await expect(
    visible(sheet.getByText("You already have an area with this name")),
  ).toHaveCount(1);
  // The refused name stays in the field.
  await expect(visible(sheet.getByLabel("NAME"))).toHaveValue(
    area.toLowerCase(),
  );
  await page.keyboard.press("Escape");

  // Project options: the Area picker moves two projects into the area.
  await putInArea(page, oneId, area);
  await putInArea(page, twoId, area);

  // Tap the tile: only its projects (remembered after a reload); tap again: all.
  await page.goto("/life/projects");
  if ((await tile.getAttribute("aria-pressed")) !== "true") await tile.click();
  await expect(cards(page, stamp)).toHaveText([
    new RegExp(one),
    new RegExp(two),
  ]);
  await expect(
    page.getByRole("heading", { name: `${area} · Active` }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: `New project in ${area}` }),
  ).toBeVisible();
  await page.reload();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  await expect(cards(page, stamp)).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^No area/ })).toBeVisible();
  // The server already renders the filtered list (cookie): no flash on a cold load.
  // Markup only: the page data in <script> keeps every card for instant tile taps.
  const html = (
    await (await page.request.get("/life/projects")).text()
  ).replace(/<script[\s\S]*?<\/script>/g, "");
  expect(html).toContain(one);
  expect(html).not.toContain(loose);

  // Drag Two above One inside the filter, then Undo.
  const moved = savedAction(page);
  await dragAbove(page, cards(page, two), cards(page, one));
  await moved;
  await expect(page).toHaveURL(/\/life\/projects$/);
  await expect(cards(page, stamp)).toHaveText([
    new RegExp(two),
    new RegExp(one),
  ]);
  await page.reload();
  await expect(cards(page, stamp)).toHaveText([
    new RegExp(two),
    new RegExp(one),
  ]);
  // Wait for this move's save: otherwise it can answer the wait meant for Undo below,
  // and the next page load aborts the Undo still in flight.
  const movedBack = savedAction(page);
  await dragAbove(page, cards(page, one), cards(page, two));
  await movedBack;
  await expect(cards(page, stamp)).toHaveText([
    new RegExp(one),
    new RegExp(two),
  ]);
  const toast = page.getByRole("status").filter({ hasText: `Moved: ${one}` });
  const undone = savedAction(page);
  await toast.getByRole("button", { name: "Undo" }).click();
  await undone;
  await expect(cards(page, stamp)).toHaveText([
    new RegExp(two),
    new RegExp(one),
  ]);

  // Project options: Move up among the area's projects (the filter is on), with Undo.
  await page.goto(`/life/projects/${oneId}/edit`);
  await expect(
    visible(page.getByText(`2 of 2 in ${area} · Active`, { exact: true })),
  ).toHaveCount(1);
  const up = savedAction(page);
  await page.getByRole("button", { name: "Move up" }).click();
  await up;
  await expect(
    visible(page.getByText(`1 of 2 in ${area} · Active`, { exact: true })),
  ).toHaveCount(1);
  const back = savedAction(page);
  await page
    .getByRole("status")
    .filter({ hasText: `Moved: ${one}` })
    .getByRole("button", { name: "Undo" })
    .click();
  await back;
  await expect(
    visible(page.getByText(`2 of 2 in ${area} · Active`, { exact: true })),
  ).toHaveCount(1);

  // New project in <Area> picks the area.
  await page.goto("/life/projects");
  await page.getByRole("link", { name: `New project in ${area}` }).click();
  await expect(page.getByRole("radio", { name: area })).toBeChecked();

  await page.goto("/life/projects");
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "false");
  await expect(cards(page, stamp)).toHaveCount(3);

  // Edit areas (21c): delete it; its projects go to No area; Undo puts them back.
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: `Edit ${area}` }).click();
  const deleted = savedAction(page);
  await page
    .getByRole("dialog", { name: area })
    .getByRole("button", { name: "Delete area" })
    .click();
  await deleted;
  await expect(page.getByRole("button", { name: `Edit ${area}` })).toHaveCount(
    0,
  );
  const restored = savedAction(page);
  await page
    .getByRole("status")
    .filter({ hasText: `Deleted: ${area}` })
    .getByRole("button", { name: "Undo" })
    .click();
  await restored;
  await expect(
    page.getByRole("button", { name: `Edit ${area}` }),
  ).toContainText("2 projects");

  await page.getByRole("link", { name: "Done" }).click();
  await tile.click();
  await expect(cards(page, stamp)).toHaveText([
    new RegExp(two),
    new RegExp(one),
  ]);
  await tile.click();
});
