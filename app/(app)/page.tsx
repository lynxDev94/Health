import type { Metadata } from "next";
import { Suspense } from "react";

import {
  CalorieSummary,
  CalorieSummarySkeleton,
} from "@/components/today/calorie-summary";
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
import { userInitial } from "@/lib/profile/user-initial";

export const metadata: Metadata = { title: "Today · Health" };

export default async function TodayPage() {
  const user = await requireAppUser();
  const today = todayInZone(user.timezone);

  return (
    <>
      <TodayHeader today={today} initial={userInitial(user.displayName)}>
        <Suspense fallback={null}>
          <WeekSessions today={today} />
        </Suspense>
      </TodayHeader>
      <Suspense fallback={<CalorieSummarySkeleton />}>
        <CalorieSummary userId={user.id} today={today} />
      </Suspense>
      {/* One boundary: the missed-day prompt appears with the card, never pushing it down. */}
      <Suspense fallback={<TodaySessionSkeleton />}>
        <MissedSession today={today} />
        <TodaySession userId={user.id} today={today} />
      </Suspense>
      <Suspense fallback={<TodayHabitsSkeleton />}>
        <TodayHabits userId={user.id} today={today} />
      </Suspense>
      <Suspense fallback={null}>
        <WeighInTile userId={user.id} today={today} />
      </Suspense>
    </>
  );
}
