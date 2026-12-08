import Link from "next/link";

import { WeighInButton } from "@/components/body/weigh-in-button";
import type { IsoDate } from "@/lib/dates/iso-date";
import { getGoalProfile, getLatestWeighIn } from "@/lib/profile/queries";
import { isWeighInDue } from "@/lib/rules/body/weigh-in-due";

/** Shown from the weigh-in weekday until this week's weight is logged. */
export async function WeighInTile({
  userId,
  today,
}: {
  userId: string;
  today: IsoDate;
}) {
  const [profile, latest] = await Promise.all([
    getGoalProfile(userId),
    getLatestWeighIn(userId, today),
  ]);
  if (
    !isWeighInDue({
      today,
      weekday: profile.weighInWeekday,
      lastWeighIn: latest?.date ?? null,
    })
  )
    return null;

  const parts = [
    latest ? `Last ${latest.weightKg} kg` : "No weigh-ins yet",
    profile.goalWeightKg === null ? null : `goal ${profile.goalWeightKg} kg`,
  ].filter(Boolean);

  return (
    <section
      aria-label="Weigh-in"
      className="flex items-center gap-3 rounded-[18px] bg-surface px-3.5 py-3"
    >
      <Link href="/body" className="flex-1">
        <div className="text-[11px] font-bold tracking-[0.1em] text-primary-text">
          WEIGH-IN DAY
        </div>
        <div className="text-sm text-foreground-soft">{parts.join(" · ")}</div>
      </Link>
      <WeighInButton
        today={today}
        lastKg={latest?.weightKg ?? null}
        className="h-11 rounded-xl bg-inverse px-4 text-sm font-bold text-inverse-foreground"
      />
    </section>
  );
}
