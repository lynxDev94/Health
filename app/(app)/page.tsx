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
import { TodayFocus } from "@/components/today/focus-card";
import { TodayFood } from "@/components/today/today-food";
import {
  TodayHabits,
  TodayHabitsSkeleton,
} from "@/components/today/today-habits";
import { TodayHeader, WeekSessions } from "@/components/today/today-header";
import { Column, Columns } from "@/components/layout/columns";
import { WeekProgress } from "@/components/today/week-progress";
import { WeighInTile } from "@/components/today/weigh-in-tile";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { userInitial } from "@/lib/profile/user-initial";

export const metadata: Metadata = { title: "Today · Health" };

export default async function TodayPage() {
  const user = await requireAppUser();
  const today = userToday(user);

  return (
    <>
      <TodayHeader today={today} initial={userInitial(user.displayName)}>
        <Suspense fallback={null}>
          <WeekSessions today={today} />
        </Suspense>
      </TodayHeader>
      <Columns>
        <Column className="lg:gap-7">
          <Suspense fallback={<CalorieSummarySkeleton />}>
            <CalorieSummary userId={user.id} today={today} />
          </Suspense>
          <Suspense fallback={null}>
            <TodayFood userId={user.id} today={today} />
          </Suspense>
        </Column>
        <Column className="lg:gap-7">
          {/* One boundary: the missed-day prompt appears with the card, never pushing it down. */}
          <Suspense fallback={<TodaySessionSkeleton />}>
            <MissedSession today={today} />
            <TodaySession userId={user.id} today={today} />
          </Suspense>
          <Suspense fallback={<TodayHabitsSkeleton />}>
            <TodayHabits userId={user.id} today={today} />
          </Suspense>
          <Suspense
            fallback={
              <div className="hidden h-[150px] rounded-card bg-muted lg:block" />
            }
          >
            <WeekProgress today={today} />
          </Suspense>
          <Suspense fallback={null}>
            <WeighInTile userId={user.id} today={today} />
          </Suspense>
          {/* Last on the page: it streams in without pushing the session or habits down. */}
          {user.spaces.enabled.includes("life") ? (
            <Suspense fallback={null}>
              <TodayFocus userId={user.id} today={today} />
            </Suspense>
          ) : null}
        </Column>
      </Columns>
    </>
  );
}
