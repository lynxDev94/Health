import "server-only";

import { cookies } from "next/headers";
import { z } from "zod";

const COOKIE_NAME = "no_access_email";
const MAX_AGE_SECONDS = 5 * 60;

/** Remembers which account was refused so /no-access can show it after sign-out. */
export async function rememberRefusedEmail(email: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, email, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/no-access",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function readRefusedEmail(): Promise<string | null> {
  const cookieStore = await cookies();
  const parsed = z.email().safeParse(cookieStore.get(COOKIE_NAME)?.value);
  return parsed.success ? parsed.data : null;
}
