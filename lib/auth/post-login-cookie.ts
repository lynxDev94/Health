import "server-only";

import { cookies } from "next/headers";

import { safeNextPath } from "./safe-next-path";

const COOKIE_NAME = "post_login_next";

/**
 * Where to send the user after the OAuth round trip. Kept in a short-lived cookie
 * scoped to the callback, so the Supabase redirect URL stays a fixed path.
 */
export async function rememberPostLoginPath(next: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, safeNextPath(next), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/auth/callback",
    maxAge: 10 * 60,
  });
}

export async function takePostLoginPath(): Promise<string> {
  const cookieStore = await cookies();
  const value = cookieStore.get(COOKIE_NAME)?.value;
  cookieStore.delete({ name: COOKIE_NAME, path: "/auth/callback" });
  return safeNextPath(value);
}
