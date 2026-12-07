"use client";

import { Button } from "@/components/ui/button";

// Catches errors from the (app) layout too, e.g. when the access check can't
// reach Supabase. The user stays signed in; "Try again" re-renders the segment.
export default function ErrorPage({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="font-display text-5xl leading-[0.9] font-extrabold">
        SOMETHING WENT WRONG
      </h1>
      <p className="text-base text-foreground-soft">
        We couldn&apos;t load this right now. Check your connection and try
        again.
      </p>
      <Button size="lg" onClick={() => retry()}>
        Try again
      </Button>
    </main>
  );
}
