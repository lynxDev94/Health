import { expect, test } from "@playwright/test";
import { visible } from "./visible";

// Runs only with the local Supabase stack (E2E_SUPABASE=1), signed in by auth.setup.ts.
test("create a habit, check it off, and it stays checked after reload", async ({
  page,
}) => {
  // Create, tick, reload, untick with Undo, then Today: more than the default 30 s on CI.
  test.setTimeout(60_000);
  const name = `Stretch ${Date.now()}`;

  await page.goto("/habits/new");
  await visible(page.getByLabel("NAME")).fill(name);
  await visible(page.getByText("Do it")).click();
  await visible(page.getByText("Every day")).click();
  await page.getByRole("button", { name: "CREATE HABIT" }).click();

  await expect(page).toHaveURL(/\/habits$/);
  const check = page.getByRole("button", { name: `Mark ${name} done` });
  await expect(check).toBeVisible();

  // Wait for the Server Action (a POST) so the reload reads the saved state.
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    check.click(),
  ]);
  const undo = page.getByRole("button", { name: `${name}: done today. Undo` });
  await expect(undo).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await expect(
    page.getByRole("button", { name: `${name}: done today. Undo` }),
  ).toHaveAttribute("aria-pressed", "true");

  // Tapping it again unticks it, with an Undo toast that ticks it back.
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    page.getByRole("button", { name: `${name}: done today. Undo` }).click(),
  ]);
  await expect(check).toHaveAttribute("aria-pressed", "false");
  const toast = page
    .getByRole("status")
    .filter({ hasText: `Unticked: ${name}` });
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    toast.getByRole("button", { name: "Undo" }).click(),
  ]);
  await expect(
    page.getByRole("button", { name: `${name}: done today. Undo` }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "HABITS THIS WEEK" }),
  ).toBeVisible();
  // Scoped to the section: while it streams in, React can keep a hidden copy in the DOM.
  await expect(
    visible(
      page.getByRole("region", { name: "HABITS THIS WEEK" }).getByText(name),
    ),
  ).toBeVisible();
});
