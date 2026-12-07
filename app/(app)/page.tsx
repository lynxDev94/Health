import type { Metadata } from "next";

import { CalorieSummary } from "@/components/today/calorie-summary";
import { HabitWeekGrid } from "@/components/today/habit-week-grid";
import { SessionCard } from "@/components/today/session-card";
import { TodayHeader } from "@/components/today/today-header";
import { WeighInTile } from "@/components/today/weigh-in-tile";
import { requireAppUser } from "@/lib/auth/session";
import { weekdayIndex } from "@/lib/dates/iso-date";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { todayPlaceholder } from "@/lib/placeholder/today";

export const metadata: Metadata = { title: "Today · Health" };

export default async function TodayPage() {
  const user = await requireAppUser();
  const today = todayInZone(user.timezone);

  return (
    <>
      <TodayHeader
        today={today}
        sessionsDone={todayPlaceholder.sessionsDone}
        sessionsTarget={todayPlaceholder.sessionsTarget}
      />
      <CalorieSummary
        kcalEaten={todayPlaceholder.kcalEaten}
        kcalTarget={todayPlaceholder.kcalTarget}
        proteinEaten={todayPlaceholder.proteinEaten}
        proteinTarget={todayPlaceholder.proteinTarget}
      />
      <SessionCard session={todayPlaceholder.session} />
      <HabitWeekGrid
        habits={todayPlaceholder.habits}
        todayIndex={weekdayIndex(today)}
      />
      <WeighInTile
        lastKg={todayPlaceholder.weighIn.lastKg}
        goalKg={todayPlaceholder.weighIn.goalKg}
      />
    </>
  );
}
