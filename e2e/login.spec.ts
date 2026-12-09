import { expect, test } from "@playwright/test";
import { visible } from "./visible";

test("login page shows the Google sign-in", async ({ page }) => {
  await page.goto("/login");

  await expect(page.getByRole("heading", { level: 1 })).toContainText("TRACK.");
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();
  await expect(
    visible(page.getByText("Private app · invited accounts only")),
  ).toBeVisible();
});

test("private routes redirect to login when signed out", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/habits");
  await expect(page).toHaveURL(/\/login\?next=%2Fhabits$/);
});

test("responses carry the security headers", async ({ request }) => {
  const response = await request.get("/login");
  const headers = response.headers();

  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
});

test("a callback without the sign-in verifier explains the other-window case", async ({
  page,
}) => {
  // What happens when iOS finishes Google sign-in outside the Home Screen app: the
  // callback arrives without the PKCE cookie set when sign-in started.
  await page.goto("/auth/callback?code=from-another-window");
  await expect(page).toHaveURL(/\/login\?error=other-browser$/);
  await expect(
    visible(page.getByText("Sign-in finished in a different browser window")),
  ).toBeVisible();
});

test("the Home Screen app explains how Google sign-in behaves", async ({
  page,
}) => {
  // iOS sets navigator.standalone in a Home Screen web app.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { value: true });
  });
  await page.goto("/login");
  await expect(
    visible(page.getByText("Google opens in a separate window.")),
  ).toBeVisible();
});

test("the web app manifest is public and opens full screen", async ({
  request,
}) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest = (await response.json()) as { display: string };
  expect(manifest.display).toBe("standalone");
});
