import { HabitWeekGrid } from "@/components/today/habit-week-grid";
import type { IsoDate } from "@/lib/dates/iso-date";
import { isoWeekday } from "@/lib/dates/iso-date-math";
import { getHabitsData } from "@/lib/habits/queries";
import { buildHabitsView } from "@/lib/habits/view-model";

/** Loads habits on its own so the rest of Today doesn't wait for them. */
export async function TodayHabits({
  userId,
  today,
}: {
  userId: string;
  today: IsoDate;
}) {
  const view = buildHabitsView(await getHabitsData(userId, today), today);
  // Yesterday can still be ticked, when it falls in this week's grid.
  const todayIndex = isoWeekday(today) - 1;
  return (
    <HabitWeekGrid
      habits={view.all}
      summary={view.summary}
      yesterdayIndex={todayIndex > 0 ? todayIndex - 1 : null}
    />
  );
}

export function TodayHabitsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading habits"
      className="h-[150px] animate-pulse rounded-card bg-muted"
    />
  );
}
