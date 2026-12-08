"use client";

import Link from "next/link";

import { applySwap } from "@/app/(app)/calendar/actions";
import type { SwapInput } from "@/lib/planning/schema";
import type { Verdict } from "@/lib/rules/planning/swap-verdict";

import { useAction } from "./use-action";

/** The verdict's buttons. "Swap anyway" is always there; the server re-checks. */
export function SwapActions({
  input,
  verdict,
  changeDay,
  backHref,
}: {
  input: Omit<SwapInput, "withChange">;
  verdict: Verdict;
  /** weekday the suggested change applies to */
  changeDay: string | null;
  backHref: string;
}) {
  const { pending, error, run } = useAction();
  const apply = (withChange: boolean) =>
    run(() => applySwap({ ...input, withChange }));
  const primary =
    "h-13 rounded-button bg-primary text-base font-bold text-primary-foreground disabled:opacity-50";
  const secondary =
    "flex h-13 items-center justify-center rounded-button border border-track text-base font-semibold disabled:opacity-50";

  return (
    <div className="flex flex-col gap-2">
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {verdict === "ok_with_change" ? (
        <>
          <button
            type="button"
            disabled={pending}
            onClick={() => apply(true)}
            className={primary}
          >
            APPLY SWAP + CHANGE
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => apply(false)}
            className={secondary}
          >
            Swap only{changeDay ? `, keep ${changeDay}` : ""}
          </button>
        </>
      ) : verdict === "ok" ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => apply(false)}
          className={primary}
        >
          APPLY SWAP
        </button>
      ) : (
        <>
          <Link href={backHref} className={secondary}>
            Back
          </Link>
          <button
            type="button"
            disabled={pending}
            onClick={() => apply(false)}
            className={secondary}
          >
            Swap anyway
          </button>
        </>
      )}
    </div>
  );
}
