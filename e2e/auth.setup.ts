import { createServerClient } from "@supabase/ssr";
import { expect, type Page, test as setup } from "@playwright/test";

import {
  AUTH_STATE_PATH,
  E2E_USER,
  ONBOARD_AUTH_STATE_PATH,
  ONBOARD_USER,
} from "./test-user";

type Cookie = { name: string; value: string };

/**
 * Signs a seeded user in against the local Supabase stack and puts the session cookies
 * in the browser exactly as @supabase/ssr writes them, so the app sees a normal session.
 */
async function signIn(
  page: Page,
  baseURL: string | undefined,
  user: { email: string; password: string },
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Local Supabase URL and key are required.");
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    throw new Error("E2E auth only runs against a local Supabase stack.");
  }

  const jar = new Map<string, string>();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: (): Cookie[] =>
        [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => {
        for (const { name, value } of cookies) jar.set(name, value);
      },
    },
  });

  const { error } = await supabase.auth.signInWithPassword(user);
  if (error) throw new Error(`E2E sign-in failed: ${error.message}`);
  if (jar.size === 0) throw new Error("Sign-in wrote no session cookies.");

  const domain = new URL(baseURL ?? "http://localhost:3000").hostname;
  await page.context().addCookies(
    [...jar].map(([name, value]) => ({
      name,
      value,
      domain,
      path: "/",
      httpOnly: false,
      sameSite: "Lax" as const,
    })),
  );
}

setup("sign in the e2e user", async ({ page, baseURL }) => {
  await signIn(page, baseURL, E2E_USER);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "HABITS THIS WEEK" }),
  ).toBeVisible();
  await page.context().storageState({ path: AUTH_STATE_PATH });
});

setup("sign in the onboarding user", async ({ page, baseURL }) => {
  await signIn(page, baseURL, ONBOARD_USER);
  // Signed in: the app answers with onboarding (or Today, if a retried run finished it).
  await page.goto("/onboarding/about");
  await expect(page).toHaveURL(/\/onboarding\/about$/);
  // Scoped to <main>: the streamed page can leave a hidden copy in the DOM.
  await expect(page.getByRole("main").getByLabel("BIRTH YEAR")).toBeVisible();
  await page.context().storageState({ path: ONBOARD_AUTH_STATE_PATH });
});
