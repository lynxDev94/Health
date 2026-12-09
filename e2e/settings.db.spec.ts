import { expect, type Page, test } from "@playwright/test";

import { signIn } from "./sign-in";
import { E2E_USER } from "./test-user";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Every setting changed here is put back in `finally`, even when an assertion fails,
// so retries and later tests start from the seed.

const radio = (page: Page, name: string) =>
  page.getByRole("radio", { name, exact: true });

/** The settings server action posts back to /settings; wait for it before reloading. */
const settingsSaved = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/settings",
  );

/** Taps the radio's label, as a user does (the input itself is visually hidden). */
async function pick(page: Page, name: string) {
  if (await radio(page, name).isChecked()) return;
  const saved = settingsSaved(page);
  await visible(page.locator("label"))
    .filter({ has: radio(page, name) })
    .click();
  await saved;
  await expect(radio(page, name)).toBeChecked();
}

async function restoreSeedLook(page: Page) {
  await page.goto("/settings");
  await pick(page, "Ember theme");
  await pick(page, "Dark");
  await page.reload();
  await expect(radio(page, "Ember theme")).toBeChecked();
  await expect(radio(page, "Dark")).toBeChecked();
}

test("open Settings from Today and change the theme", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Profile and settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("main")).toContainText(E2E_USER.email);

  try {
    await pick(page, "Volt theme");
    await pick(page, "Light");
    await expect(visible(page.locator("html"))).toHaveClass(/\blight\b/);

    // Saved on the profile: still there after a reload.
    await page.reload();
    await expect(radio(page, "Volt theme")).toBeChecked();
    await expect(radio(page, "Light")).toBeChecked();
    await expect(visible(page.locator("html"))).toHaveClass(/\blight\b/);
  } finally {
    await restoreSeedLook(page);
  }
  await expect(visible(page.locator("html"))).toHaveClass(/\bdark\b/);
});

async function selectZone(page: Page, zone: string) {
  const saved = settingsSaved(page);
  await page.getByRole("combobox", { name: "Time zone" }).selectOption(zone);
  await saved;
}

test("change the time zone", async ({ page }) => {
  await page.goto("/settings");
  const zone = page.getByRole("combobox", { name: "Time zone" });
  const saved = await zone.inputValue();
  // UTC+0 all year, like the seeded UTC, so other tests' "today" can't shift meanwhile.
  const other =
    saved === "Africa/Abidjan" ? "Atlantic/Reykjavik" : "Africa/Abidjan";

  try {
    await selectZone(page, other);
    await page.reload();
    await expect(zone).toHaveValue(other);
  } finally {
    await page.goto("/settings");
    if ((await zone.inputValue()) !== saved) await selectZone(page, saved);
    await page.reload();
    await expect(zone).toHaveValue(saved);
  }
});

test("change when the day starts", async ({ page }) => {
  // The seed starts the day at 00:00 so the specs' UTC "today" holds. Briefly moving
  // it to 01:00 could shift other tests' day only in the first hours after midnight UTC.
  test.skip(new Date().getUTCHours() < 2, "Near midnight UTC");
  await page.goto("/settings");
  const dayStart = page.getByRole("combobox", { name: "Day starts at" });
  await expect(dayStart).toHaveValue("0");

  try {
    const saved = settingsSaved(page);
    await dayStart.selectOption("01:00");
    await saved;
    await page.reload();
    await expect(dayStart).toHaveValue("1");
  } finally {
    await page.goto("/settings");
    if ((await dayStart.inputValue()) !== "0") {
      const saved = settingsSaved(page);
      await dayStart.selectOption("00:00");
      await saved;
    }
    await page.reload();
    await expect(dayStart).toHaveValue("0");
  }
});

test.describe("log out", () => {
  // Its own session: logging out must not end the shared one the other tests use.
  test.use({ storageState: { cookies: [], origins: [] } });

  test("log out ends this session and returns to login", async ({
    page,
    baseURL,
  }) => {
    await signIn(page, baseURL, E2E_USER);
    await page.goto("/settings");
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
  });
});
