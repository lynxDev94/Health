import type { Metadata } from "next";
import { Suspense } from "react";

import { CalorieSummary } from "@/components/today/calorie-summary";
import { MissedSession } from "@/components/today/missed-session-card";
import {
  TodaySession,
  TodaySessionSkeleton,
} from "@/components/today/session-card";
import {
  TodayHabits,
  TodayHabitsSkeleton,
} from "@/components/today/today-habits";
import { TodayHeader, WeekSessions } from "@/components/today/today-header";
import { WeighInTile } from "@/components/today/weigh-in-tile";
import { requireAppUser } from "@/lib/auth/session";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { todayPlaceholder } from "@/lib/placeholder/today";

export const metadata: Metadata = { title: "Today · Health" };

export default async function TodayPage() {
  const user = await requireAppUser();
  const today = todayInZone(user.timezone);

  return (
    <>
      <TodayHeader today={today}>
        <Suspense fallback={null}>
          <WeekSessions today={today} />
        </Suspense>
      </TodayHeader>
      <CalorieSummary
        kcalEaten={todayPlaceholder.kcalEaten}
        kcalTarget={todayPlaceholder.kcalTarget}
        proteinEaten={todayPlaceholder.proteinEaten}
        proteinTarget={todayPlaceholder.proteinTarget}
      />
      {/* One boundary: the missed-day prompt appears with the card, never pushing it down. */}
      <Suspense fallback={<TodaySessionSkeleton />}>
        <MissedSession today={today} />
        <TodaySession userId={user.id} today={today} />
      </Suspense>
      <Suspense fallback={<TodayHabitsSkeleton />}>
        <TodayHabits userId={user.id} today={today} />
      </Suspense>
      <WeighInTile
        lastKg={todayPlaceholder.weighIn.lastKg}
        goalKg={todayPlaceholder.weighIn.goalKg}
      />
    </>
  );
}
