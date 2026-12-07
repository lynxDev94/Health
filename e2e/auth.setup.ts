import { createServerClient } from "@supabase/ssr";
import { expect, test as setup } from "@playwright/test";

import { AUTH_STATE_PATH, E2E_USER } from "./test-user";

type Cookie = { name: string; value: string };

/**
 * Signs the seeded user in against the local Supabase stack and stores the session
 * cookies exactly as @supabase/ssr writes them, so the app sees a normal session.
 */
setup("sign in the e2e user", async ({ page, baseURL }) => {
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

  const { error } = await supabase.auth.signInWithPassword(E2E_USER);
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

  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "HABITS THIS WEEK" }),
  ).toBeVisible();
  await page.context().storageState({ path: AUTH_STATE_PATH });
});
