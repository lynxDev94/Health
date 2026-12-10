import { readFileSync } from "node:fs";

import { expect, type Page, test } from "@playwright/test";
import { visible } from "./visible";

// Discard and resume a scan, Rename with a fresh estimate, Fix with a hint, and Estimate
// in the scan's item editor. The Python API is mocked: tests never call a real model.
const fixture = readFileSync(
  "backend/tests/fixtures/scan_response.json",
  "utf8",
);

/** The fixture's scan with one other food, as a text or hint estimate returns it. */
function oneItem(name: string, kcal: number, protein: number): string {
  return JSON.stringify({
    ...JSON.parse(fixture),
    items: [
      {
        name,
        grams: 100,
        per100: { kcal, protein, carbs: 0, fat: 5 },
        confidence: "high",
      },
    ],
    note: null,
  });
}

async function testJpeg(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 48;
    const context = canvas.getContext("2d");
    if (context) {
      context.fillStyle = "#c86";
      context.fillRect(0, 0, 64, 48);
    }
    return canvas.toDataURL("image/jpeg", 0.8);
  });
  return Buffer.from(dataUrl.split(",")[1] ?? "", "base64");
}

async function scanPhoto(page: Page) {
  await page.goto("/food/new/scan?kind=photo");
  const main = page.getByRole("main");
  await visible(main.getByLabel("Choose from library")).setInputFiles({
    name: "meal.jpg",
    mimeType: "image/jpeg",
    buffer: await testJpeg(page),
  });
  await expect(
    visible(main.getByText("Chicken breast, grilled", { exact: true })),
  ).toBeVisible();
}

test("Discard leaves the scan; Add food offers the last scan instead of reopening it", async ({
  page,
}) => {
  await page.route("**/api/py/food/scan/image**", (route) =>
    route.fulfill({ contentType: "application/json", body: fixture }),
  );

  await scanPhoto(page);
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page).toHaveURL(/\/food\/new\?/);
  await expect(page.getByRole("region", { name: "Last scan" })).toHaveCount(0);

  // A scan left without logging: Add food shows the banner and stays on Add food.
  await scanPhoto(page);
  await page.goto("/food/new");
  const banner = page.getByRole("region", { name: "Last scan" });
  await expect(visible(banner.getByText(/3 items, not logged/))).toBeVisible();
  await expect(page).toHaveURL(/\/food\/new$/);

  await banner.getByRole("link", { name: "Resume last scan" }).click();
  await expect(page).toHaveURL(/resume=1/);
  const main = page.getByRole("main");
  await expect(
    visible(main.getByText("White rice, cooked", { exact: true })),
  ).toBeVisible();
  await expect(
    visible(main.getByText("596 KCAL", { exact: true })),
  ).toBeVisible();
  // The photo isn't kept: a new photo is one tap away.
  await expect(main.getByRole("link", { name: "Retake photo" })).toBeVisible();

  await page.goto("/food/new");
  await page.getByRole("button", { name: "Discard last scan" }).click();
  await expect(page.getByRole("region", { name: "Last scan" })).toHaveCount(0);
  expect(
    await page.evaluate(() =>
      window.localStorage.getItem("health:food-scan-draft"),
    ),
  ).toBeNull();
});

test("Rename re-estimates an item at the same grams", async ({ page }) => {
  let body: unknown = null;
  await page.route("**/api/py/food/scan/image**", (route) =>
    route.fulfill({ contentType: "application/json", body: fixture }),
  );
  await page.route("**/api/py/food/scan/text", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({
      contentType: "application/json",
      body: oneItem("Chicken schnitzel", 200, 25),
    });
  });

  await scanPhoto(page);
  const main = page.getByRole("main");
  await main
    .getByRole("button", { name: "Rename: Chicken breast, grilled" })
    .click();
  await visible(main.getByLabel("RENAME (150 G)")).fill("Chicken schnitzel");
  await main.getByRole("button", { name: "Rename & re-estimate" }).click();

  await expect(
    visible(main.getByText("Chicken schnitzel", { exact: true })),
  ).toBeVisible();
  expect(body).toEqual({ text: "Chicken schnitzel, 150 g" });
  // 150 g × 200 + 200 g × 130 + 10 g × 884 per 100 g
  await expect(
    visible(main.getByText("648 KCAL", { exact: true })),
  ).toBeVisible();
});

test("Fix with a hint scans the photo again with the hint", async ({
  page,
}) => {
  const hints: (string | null)[] = [];
  let calls = 0;
  await page.route("**/api/py/food/scan/image**", (route) => {
    calls += 1;
    hints.push(route.request().headers()["x-scan-hint"] ?? null);
    return route.fulfill({
      contentType: "application/json",
      body: calls === 1 ? fixture : oneItem("Turkey breast", 135, 30),
    });
  });

  await scanPhoto(page);
  const main = page.getByRole("main");
  await visible(main.getByLabel("FIX WITH A HINT")).fill("it's turkey");
  await main.getByRole("button", { name: "Re-estimate", exact: true }).click();

  await expect(
    visible(main.getByText("Turkey breast", { exact: true })),
  ).toBeVisible();
  expect(hints).toEqual([null, "it's%20turkey"]);
  // The hint goes in a header, never in the URL.
  expect(page.url()).not.toContain("turkey");
});

test("an added item can be estimated from its name and amount", async ({
  page,
}) => {
  let calls = 0;
  let body: unknown = null;
  await page.route("**/api/py/food/scan/image**", (route) =>
    route.fulfill({ contentType: "application/json", body: fixture }),
  );
  await page.route("**/api/py/food/scan/text", (route) => {
    calls += 1;
    body = route.request().postDataJSON();
    return route.fulfill({
      contentType: "application/json",
      body: oneItem("Dumplings", 220, 9),
    });
  });

  await scanPhoto(page);
  const main = page.getByRole("main");
  await main.getByRole("button", { name: "Add missing item" }).click();
  await visible(main.getByLabel("ITEM", { exact: true })).fill("Dumplings");
  await visible(main.getByLabel("HOW MUCH? (OPTIONAL, FOR ESTIMATE)")).fill(
    "5 pieces",
  );
  await main
    .getByRole("button", { name: "Estimate amount, kcal and protein" })
    .click();

  await expect(visible(main.getByLabel("AMOUNT G"))).toHaveValue("100");
  await expect(visible(main.getByLabel("KCAL", { exact: true }))).toHaveValue(
    "220",
  );
  expect(calls).toBe(1);
  expect(body).toEqual({ text: "Dumplings, 5 pieces" });
});
