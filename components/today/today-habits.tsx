import { HabitWeekGrid } from "@/components/today/habit-week-grid";
import type { IsoDate } from "@/lib/dates/iso-date";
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
  return (
    <HabitWeekGrid habits={view.all} summary={view.summary} today={today} />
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
