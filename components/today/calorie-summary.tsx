import Link from "next/link";

import { ProgressBar } from "@/components/ui/progress-bar";
import type { IsoDate } from "@/lib/dates/iso-date";
import { getDayTotals } from "@/lib/food/queries";
import { formatNumber } from "@/lib/format";
import { getUserTargets } from "@/lib/profile/targets";
import { percentOf, remaining } from "@/lib/rules/progress";

import { AddFoodButton, FoodLogButton } from "./add-food-button";

/** Calories left and protein against today's targets, from today's meals. */
export async function CalorieSummary({
  userId,
  today,
}: {
  userId: string;
  today: IsoDate;
}) {
  const [{ targets }, eaten] = await Promise.all([
    getUserTargets(userId, today),
    getDayTotals(userId, today),
  ]);
  const kcalEaten = Math.round(eaten.kcal);
  const proteinEaten = Math.round(eaten.protein);

  return (
    <section
      aria-label="Calories and protein"
      className="flex flex-col gap-2.5"
    >
      <h1 className="font-display text-[64px] leading-[0.9] font-extrabold tracking-[-0.01em] md:text-[80px]">
        {formatNumber(targets ? remaining(kcalEaten, targets.kcal) : kcalEaten)}
        <span className="text-[26px] font-bold text-muted-foreground md:text-[32px]">
          {targets ? " KCAL LEFT" : " KCAL EATEN"}
        </span>
      </h1>
      <Link href="/food" className="grid grid-cols-2 gap-3 rounded-cell">
        <Stat
          label="Eaten"
          value={`${formatNumber(kcalEaten)}${targets ? ` / ${formatNumber(targets.kcal)}` : ""}`}
          percent={targets ? percentOf(kcalEaten, targets.kcal) : 0}
          tone="foreground"
        />
        <Stat
          label="Protein"
          value={`${proteinEaten}${targets ? ` / ${targets.proteinG}` : ""} g`}
          percent={targets ? percentOf(proteinEaten, targets.proteinG) : 0}
          tone="primary"
        />
      </Link>
      {targets ? null : (
        <p className="text-xs text-muted-foreground">
          Log your weight on{" "}
          <Link
            href="/body"
            className="font-semibold text-primary-text underline-offset-4 hover:underline"
          >
            Body &amp; goals
          </Link>{" "}
          to get calorie and protein targets.
        </p>
      )}
      <AddFoodButton />
      <FoodLogButton />
    </section>
  );
}

/** Same size as the summary, so streaming it in doesn't move the page. */
export function CalorieSummarySkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading"
      className="flex flex-col gap-2.5"
    >
      <div className="h-[58px] w-3/4 rounded-cell bg-muted md:h-[72px]" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-7 rounded-cell bg-muted" />
        <div className="h-7 rounded-cell bg-muted" />
      </div>
      <div className="mt-1 h-14 rounded-button bg-muted" />
      <div className="h-11 rounded-button bg-muted" />
    </div>
  );
}

function Stat({
  label,
  value,
  percent,
  tone,
}: {
  label: string;
  value: string;
  percent: number;
  tone: "foreground" | "primary";
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between text-[13px]">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold">{value}</span>
      </div>
      <ProgressBar percent={percent} label={`${label} vs target`} tone={tone} />
    </div>
  );
}
