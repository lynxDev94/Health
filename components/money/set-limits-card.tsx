"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { snoozeLimitsPrompt } from "@/app/(app)/money/actions";

/** 22b: after three paydays, offer limits from history; "Not now" hides it for 30 days. */
export function SetLimitsCard({
  finishedPeriods,
}: {
  finishedPeriods: number;
}) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState<string | null>(null);

  function notNow() {
    setFailed(null);
    startTransition(async () => {
      const result = await snoozeLimitsPrompt();
      if (!result.ok) setFailed(result.error);
    });
  }

  return (
    <section
      aria-labelledby="set-limits-title"
      className="flex flex-col gap-2.5 rounded-[18px] border border-primary bg-surface px-4 py-3.5"
    >
      <h2 id="set-limits-title" className="text-[15px] font-bold">
        You have {finishedPeriods} paydays of history
      </h2>
      <p className="text-[13px] leading-snug text-foreground-soft">
        Want limits based on what you usually spend? You can change or skip any
        of them.
      </p>
      <div className="flex gap-2">
        <Link
          href="/money/limits"
          className="flex h-11 items-center rounded-[14px] bg-primary px-4 text-sm font-bold text-primary-foreground"
        >
          Set limits
        </Link>
        <button
          type="button"
          onClick={notNow}
          disabled={pending}
          className="h-11 rounded-[14px] border border-track px-4 text-sm font-semibold text-foreground-soft disabled:opacity-60"
        >
          Not now
        </button>
      </div>
      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          {failed}
        </p>
      ) : null}
    </section>
  );
}
