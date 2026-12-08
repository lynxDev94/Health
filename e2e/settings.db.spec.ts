import { expect, type Page, test } from "@playwright/test";

import { signIn } from "./sign-in";
import { E2E_USER } from "./test-user";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
// Every setting changed here is put back in `finally`, even when an assertion fails,
// so retries and later tests start from the seed.

async function restoreSeedLook(page: Page) {
  await page.goto("/settings");
  await page.getByRole("radio", { name: "Ember theme" }).check();
  await page.getByRole("radio", { name: "Dark" }).check();
  await page.reload();
  await expect(page.getByRole("radio", { name: "Ember theme" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
}

test("open Settings from Today and change the theme", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Profile and settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("main")).toContainText(E2E_USER.email);

  try {
    const volt = page.getByRole("radio", { name: "Volt theme" });
    await volt.check();
    await expect(volt).toBeChecked();

    await page.getByRole("radio", { name: "Light" }).check();
    await expect(page.locator("html")).toHaveClass(/\blight\b/);

    // Saved on the profile: still there after a reload.
    await page.reload();
    await expect(volt).toBeChecked();
    await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();
    await expect(page.locator("html")).toHaveClass(/\blight\b/);
  } finally {
    await restoreSeedLook(page);
  }
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});

test("change the time zone", async ({ page }) => {
  await page.goto("/settings");
  const zone = page.getByRole("combobox", { name: "Time zone" });
  const saved = await zone.inputValue();
  // Same offset as the seeded Vilnius, so other tests' "today" can't shift meanwhile.
  const other = saved === "Europe/Riga" ? "Europe/Tallinn" : "Europe/Riga";

  try {
    await zone.selectOption(other);
    await page.reload();
    await expect(zone).toHaveValue(other);
  } finally {
    await page.goto("/settings");
    await zone.selectOption(saved);
    await page.reload();
    await expect(zone).toHaveValue(saved);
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
