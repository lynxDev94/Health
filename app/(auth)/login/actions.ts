"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { rememberPostLoginPath } from "@/lib/auth/post-login-cookie";
import { createClient } from "@/lib/supabase/server";

export async function signInWithGoogle(formData: FormData): Promise<never> {
  const origin = await requestOrigin();
  if (!origin) redirect("/login?error=1");

  const next = formData.get("next");
  await rememberPostLoginPath(typeof next === "string" ? next : "/");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback`,
      queryParams: { prompt: "select_account" },
    },
  });

  if (error || !data.url) redirect("/login?error=1");
  redirect(data.url);
}

// Server Actions are same-origin POSTs (Next.js checks Origin against Host), so
// the request's origin is this deployment's URL. Supabase additionally only
// accepts redirect URLs on its allowlist (Auth -> URL Configuration).
async function requestOrigin(): Promise<string | null> {
  const headerList = await headers();
  const origin = headerList.get("origin");
  if (origin) return origin;
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  if (!host) return null;
  const proto = headerList.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}
