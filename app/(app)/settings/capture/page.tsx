import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";

import {
  CreateCaptureToken,
  RevokeCaptureToken,
} from "@/components/settings/capture-tokens";
import { requireAppUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "iPhone capture · Settings" };

/**
 * Personal capture tokens for the iPhone Shortcut ("Hey Siri, add to inbox"), and how to
 * set it up. Setup steps also live in docs/iphone-capture.md.
 */
export default async function CaptureSettingsPage() {
  const user = await requireAppUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("life_capture_tokens")
    .select("id, name, created_at, last_used_at, revoked_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error("Could not load capture tokens.");
  const endpoint = await endpointUrl();
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: user.timezone,
  });
  const formatDate = (iso: string) => date.format(new Date(iso));

  return (
    <div className="flex flex-col gap-5 md:max-w-2xl">
      <header className="flex items-center gap-2">
        <Link
          href="/settings"
          className="-ml-1 flex h-11 items-center gap-1 pr-3 text-[15px] font-semibold"
        >
          <ChevronLeft size={22} aria-hidden="true" />
          Settings
        </Link>
      </header>
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[40px] leading-[0.95] font-extrabold uppercase">
          iPhone capture
        </h1>
        <p className="text-sm text-muted-foreground">
          Say &ldquo;Hey Siri, add to inbox&rdquo; and it lands in Life&apos;s
          Inbox. A token lets the Shortcut add to your inbox and nothing else.
        </p>
      </div>

      <section aria-labelledby="tokens-title" className="flex flex-col gap-3">
        <h2
          id="tokens-title"
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
        >
          TOKENS
        </h2>
        {data.length > 0 ? (
          <ul className="flex flex-col rounded-[18px] bg-surface px-4">
            {data.map((token) => (
              <li
                key={token.id}
                className="flex min-h-14 items-center gap-3 border-b border-border py-2 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">
                    {token.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {token.revoked_at
                      ? `Revoked ${formatDate(token.revoked_at)}`
                      : token.last_used_at
                        ? `Last used ${formatDate(token.last_used_at)}`
                        : `Made ${formatDate(token.created_at)}, not used yet`}
                  </p>
                </div>
                {token.revoked_at ? null : (
                  <RevokeCaptureToken tokenId={token.id} name={token.name} />
                )}
              </li>
            ))}
          </ul>
        ) : null}
        <CreateCaptureToken />
      </section>

      <section aria-labelledby="setup-title" className="flex flex-col gap-2">
        <h2
          id="setup-title"
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
        >
          SET UP THE SHORTCUT
        </h2>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm leading-relaxed text-foreground-soft">
          <li>
            Open Shortcuts, tap +, and name the shortcut &ldquo;Add to
            inbox&rdquo; (that name is what you say to Siri).
          </li>
          <li>
            Add &ldquo;Dictate Text&rdquo; (or &ldquo;Ask for Input&rdquo;).
          </li>
          <li>
            Add &ldquo;Get Contents of URL&rdquo; with URL{" "}
            <code className="rounded-cell bg-muted px-1 py-0.5 text-[13px] break-all">
              {endpoint}
            </code>
            , Method POST, a header{" "}
            <code className="rounded-cell bg-muted px-1 py-0.5 text-[13px]">
              Authorization
            </code>{" "}
            set to{" "}
            <code className="rounded-cell bg-muted px-1 py-0.5 text-[13px]">
              Bearer
            </code>{" "}
            followed by a space and your token, and Request Body JSON with a
            text field{" "}
            <code className="rounded-cell bg-muted px-1 py-0.5 text-[13px]">
              title
            </code>{" "}
            set to the dictated text.
          </li>
          <li>
            Optional: add &ldquo;Show Notification&rdquo; with &ldquo;Added to
            inbox&rdquo;.
          </li>
          <li>
            Say &ldquo;Hey Siri, add to inbox&rdquo;. Lost the phone? Revoke its
            token here.
          </li>
        </ol>
      </section>
    </div>
  );
}

async function endpointUrl(): Promise<string> {
  const host = (await headers()).get("host") ?? "your-app.vercel.app";
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return `${local ? "http" : "https"}://${host}/hooks/life/inbox`;
}
