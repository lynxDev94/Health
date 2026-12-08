import { createServerClient } from "@supabase/ssr";
import type { Page } from "@playwright/test";

type Cookie = { name: string; value: string };

/**
 * Signs a seeded user in against the local Supabase stack and puts the session cookies
 * in the browser exactly as @supabase/ssr writes them, so the app sees a normal session.
 */
export async function signIn(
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
