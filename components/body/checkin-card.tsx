"use client";

import { useAction } from "@/components/calendar/use-action";
import { answerCheckin } from "@/app/(app)/body/actions";
import type { Adjustment } from "@/lib/rules/body/adjustment";

/** The 4-week check-in: a suggested calorie change to accept or decline. */
export function CheckinCard({
  checkin,
  kcal,
}: {
  checkin: Adjustment;
  kcal: number;
}) {
  const { pending, error, run } = useAction();
  const next = kcal + checkin.deltaKcal;
  const text =
    checkin.kind === "stall"
      ? `Your weight has barely moved for 3 weeks. Eat ${Math.abs(checkin.deltaKcal)} kcal less a day (${next} kcal)?`
      : `You're losing more than 1% of your weight a week. Eat ${checkin.deltaKcal} kcal more a day (${next} kcal) to keep muscle?`;
  return (
    <section
      aria-labelledby="checkin-title"
      className="flex flex-col gap-2.5 rounded-[18px] border-2 border-primary bg-surface p-3.5"
    >
      <h2
        id="checkin-title"
        className="text-[11px] font-bold tracking-[0.1em] text-primary-text"
      >
        4-WEEK CHECK-IN
      </h2>
      <p className="text-sm">{text}</p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => answerCheckin(true))}
          className="h-11 rounded-xl bg-primary text-sm font-bold text-primary-foreground disabled:opacity-60"
        >
          Accept
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => answerCheckin(false))}
          className="h-11 rounded-xl border border-track text-sm font-semibold disabled:opacity-60"
        >
          Keep as is
        </button>
      </div>
    </section>
  );
}
