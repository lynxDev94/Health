import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";

import { Column, Columns } from "@/components/layout/columns";
import { AvoidHeroCard } from "@/components/habits/avoid-hero-card";
import { DailyHabitList } from "@/components/habits/daily-habit-list";
import { HabitHeatmap } from "@/components/habits/habit-heatmap";
import { HabitsEmptyState } from "@/components/habits/habits-empty-state";
import { WeeklyHabitList } from "@/components/habits/weekly-habit-list";
import { buttonVariants } from "@/components/ui/button";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { getHabitsData } from "@/lib/habits/queries";
import { buildHabitsView } from "@/lib/habits/view-model";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Habits · Health" };

export default async function HabitsPage() {
  const user = await requireAppUser();
  const today = userToday(user);
  const view = buildHabitsView(await getHabitsData(user.id, today), today);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-[34px] leading-none font-extrabold tracking-[0.02em]">
            HABITS
          </h1>
          {view.isEmpty ? null : (
            <p className="text-[13px] text-muted-foreground">
              Today {view.summary.done} of {view.summary.due} done
            </p>
          )}
        </div>
        <Link
          href="/habits/new"
          className={cn(
            buttonVariants({ size: "sm" }),
            "rounded-full font-bold",
          )}
        >
          <Plus size={16} strokeWidth={2.5} aria-hidden="true" />
          New
        </Link>
      </header>

      {view.isEmpty ? (
        <HabitsEmptyState />
      ) : (
        <Columns>
          <Column>
            {view.avoidHero ? <AvoidHeroCard view={view.avoidHero} /> : null}
            <DailyHabitList habits={view.daily} />
          </Column>
          <Column>
            <WeeklyHabitList habits={view.weekly} />
            <HabitHeatmap
              days={view.heatmap}
              today={today}
              habits={view.all.map(({ habit, days }) => ({
                id: habit.id,
                name: habit.name,
                type: habit.type,
                perWeek: habit.frequency === "per_week",
                days: days.map(({ date, state }) => ({ date, state })),
              }))}
            />
          </Column>
        </Columns>
      )}
    </div>
  );
}
