import { readFileSync } from "node:fs";

import { expect, type Page, test } from "@playwright/test";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// The Python API is mocked: tests never call a real model (CLAUDE.md). The fixture's
// scan_id is a finished scan seeded in supabase/tests/e2e_seed.sql.
const fixture = readFileSync(
  "backend/tests/fixtures/scan_response.json",
  "utf8",
);

/** A small real JPEG, drawn in the page, so the in-browser resize can decode it. */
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

test("scan a meal photo, check it and save it to the log", async ({ page }) => {
  const sent: {
    auth: string | null;
    type: string | null;
    kind: string | null;
  }[] = [];
  await page.route("**/api/py/food/scan/image**", (route) => {
    const request = route.request();
    sent.push({
      auth: request.headers()["authorization"] ?? null,
      type: request.headers()["content-type"] ?? null,
      kind: new URL(request.url()).searchParams.get("kind"),
    });
    return route.fulfill({ contentType: "application/json", body: fixture });
  });

  await page.goto("/food/new");
  await page.getByRole("link", { name: /SCAN YOUR MEAL/ }).click();
  await expect(page).toHaveURL(/\/food\/new\/scan\?kind=photo/);

  const main = page.getByRole("main");
  await visible(main.getByLabel("Choose from library")).setInputFiles({
    name: "meal.jpg",
    mimeType: "image/jpeg",
    buffer: await testJpeg(page),
  });

  await expect(
    visible(main.getByText("Chicken breast, grilled", { exact: true })),
  ).toBeVisible();
  await expect(visible(main.getByText("White rice, cooked"))).toBeVisible();
  // 150 g × 165 + 200 g × 130 + 10 g × 884 per 100 g
  await expect(
    visible(main.getByText("596 KCAL", { exact: true })),
  ).toBeVisible();
  // The olive oil came back with low confidence.
  await expect(
    visible(main.getByText("Check this: rough guess")),
  ).toBeVisible();
  await expect(main.getByRole("img", { name: "Your photo" })).toBeVisible();

  expect(sent).toHaveLength(1);
  expect(sent[0]?.auth).toMatch(/^Bearer ey/);
  expect(sent[0]?.type).toBe("image/jpeg");
  expect(sent[0]?.kind).toBe("photo");

  await page.getByRole("button", { name: "SAVE TO LOG" }).click();
  await expect(page).toHaveURL(/\/food\?date=/);
  await expect(
    page.getByRole("button", { name: "Chicken breast, grilled 150 g" }).first(),
  ).toBeVisible();
});

test("typed text goes to the scan screen and is estimated", async ({
  page,
}) => {
  let body: unknown = null;
  await page.route("**/api/py/food/scan/text", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ contentType: "application/json", body: fixture });
  });

  await page.goto("/food/new");
  const main = page.getByRole("main");
  await visible(main.getByLabel("DESCRIBE WHAT YOU ATE")).fill(
    "chicken, rice and a bit of oil",
  );
  await main.getByRole("button", { name: "Estimate" }).click();

  await expect(page).toHaveURL(/\/food\/new\/scan\?kind=text/);
  await expect(
    visible(main.getByText("Chicken breast, grilled", { exact: true })),
  ).toBeVisible();
  expect(body).toEqual({ text: "chicken, rice and a bit of oil" });
  // The text is not in the URL.
  expect(page.url()).not.toContain("chicken");
});

test("the daily limit shows its message and a manual fallback", async ({
  page,
}) => {
  await page.route("**/api/py/food/scan/image**", (route) =>
    route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({
        code: "daily_limit",
        message:
          "You've used your 30 scans for the last 24 hours. Enter this meal manually.",
      }),
    }),
  );

  await page.goto("/food/new/scan?kind=label");
  const main = page.getByRole("main");
  await visible(main.getByLabel("Choose from library")).setInputFiles({
    name: "label.jpg",
    mimeType: "image/jpeg",
    buffer: await testJpeg(page),
  });

  await expect(main.getByRole("alert")).toHaveText(
    "You've used your 30 scans for the last 24 hours. Enter this meal manually.",
  );
  await expect(main.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await main.getByRole("link", { name: "Enter it manually" }).click();
  await expect(page).toHaveURL(/\/food\/new\/confirm\?source=manual/);
});

test("Estimate fills a manual item from its name", async ({ page }) => {
  const name = `Chicken rice bowl ${Date.now()}`;
  let body: unknown = null;
  await page.route("**/api/py/food/scan/text", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({ contentType: "application/json", body: fixture });
  });

  await page.goto("/food/new");
  await page.getByRole("link", { name: "Enter them manually" }).click();
  await expect(page).toHaveURL(/\/food\/new\/confirm\?source=manual/);

  const main = page.getByRole("main");
  await visible(main.getByLabel("ITEM", { exact: true })).fill(name);
  await main
    .getByRole("button", { name: "Estimate amount, kcal and protein" })
    .click();

  // The fixture's three parts become one food: 360 g at 165.5 kcal and 14.4 g protein per 100 g.
  await expect(visible(main.getByLabel("AMOUNT G"))).toHaveValue("360");
  await expect(visible(main.getByLabel("KCAL", { exact: true }))).toHaveValue(
    "595.8",
  );
  await expect(visible(main.getByLabel("PROTEIN G"))).toHaveValue("51.8");
  await expect(visible(main.getByText(/Rough guess/))).toBeVisible();
  // No amount was given, so only the name was sent.
  expect(body).toEqual({ text: name });

  // A smaller portion: the numbers follow the amount.
  await visible(main.getByLabel("AMOUNT G")).fill("180");
  await expect(visible(main.getByLabel("KCAL", { exact: true }))).toHaveValue(
    "297.9",
  );
  await expect(visible(main.getByLabel("PROTEIN G"))).toHaveValue("25.9");

  await main.getByRole("button", { name: "Done" }).click();
  await expect(
    visible(main.getByText("298 KCAL", { exact: true })),
  ).toBeVisible();
  await page.getByRole("button", { name: "SAVE TO LOG" }).click();
  await expect(page).toHaveURL(/\/food\?date=/);
  await expect(
    page.getByRole("button", { name: `${name} 180 g` }),
  ).toBeVisible();
});

test("a failed Estimate leaves the manual form usable", async ({ page }) => {
  let body: unknown = null;
  await page.route("**/api/py/food/scan/text", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({
        code: "daily_limit",
        message:
          "You've used your 30 scans for the last 24 hours. Enter this meal manually.",
      }),
    });
  });

  await page.goto("/food/new/confirm?source=manual");
  const main = page.getByRole("main");
  await visible(main.getByLabel("ITEM", { exact: true })).fill("Cepelinai");
  await visible(main.getByLabel("AMOUNT G")).fill("300");
  await main.getByRole("button", { name: "Estimate kcal and protein" }).click();

  await expect(visible(main.getByText(/used your 30 scans/))).toBeVisible();
  // The amount the user gave goes with the name.
  expect(body).toEqual({ text: "Cepelinai, 300 g" });
  await visible(main.getByLabel("KCAL", { exact: true })).fill("540");
  await main.getByRole("button", { name: "Done" }).click();
  await expect(
    visible(main.getByText("540 KCAL", { exact: true })),
  ).toBeVisible();
});
