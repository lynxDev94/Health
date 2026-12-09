import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";

import { BackLink } from "@/components/calendar/back-link";
import { HabitDayGrid } from "@/components/habits/habit-day-grid";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { getHabitsData, getSlipDates } from "@/lib/habits/queries";
import { habitIdSchema } from "@/lib/habits/schema";
import {
  buildHabitDetail,
  type HabitStreak,
  scheduleLabel,
} from "@/lib/habits/view-model";

export const metadata: Metadata = { title: "Habit · Health" };

export default async function HabitDetailPage({
  params,
}: PageProps<"/habits/[id]">) {
  const { id } = await params;
  const habitId = habitIdSchema.safeParse(id);
  if (!habitId.success) notFound();

  const user = await requireAppUser();
  const today = userToday(user);
  const [data, slipDates] = await Promise.all([
    getHabitsData(user.id, today),
    getSlipDates(user.id, habitId.data),
  ]);
  const detail = buildHabitDetail(data, habitId.data, today, slipDates);
  if (!detail) notFound();
  const { view, streak } = detail;
  const { habit } = view;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <header className="flex items-center gap-3">
        <BackLink href="/habits" label="Back to habits" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[28px] leading-tight font-extrabold tracking-[0.02em] break-words uppercase">
            {habit.name}
          </h1>
          <p className="text-[13px] text-muted-foreground">
            {habit.type === "avoid" ? "Avoid" : scheduleLabel(habit)}
          </p>
        </div>
        <Link
          href={`/habits/${habit.id}/edit`}
          aria-label="Edit habit"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted"
        >
          <Pencil size={18} aria-hidden="true" />
        </Link>
      </header>

      <StreakTiles streak={streak} avoid={habit.type === "avoid"} />

      <HabitDayGrid view={view} today={today} />
    </div>
  );
}

function StreakTiles({
  streak,
  avoid,
}: {
  streak: HabitStreak;
  avoid: boolean;
}) {
  const unit = (n: number) => `${streak.unit}${n === 1 ? "" : "s"}`;
  return (
    <dl className="grid grid-cols-2 gap-3">
      <div className="rounded-card bg-surface p-4">
        <dt className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
          {avoid ? "CLEAN NOW" : "CURRENT STREAK"}
        </dt>
        <dd className="font-display text-[34px] leading-none font-extrabold">
          {streak.current}{" "}
          <span className="text-base text-primary-text uppercase">
            {unit(streak.current)}
          </span>
        </dd>
      </div>
      <div className="rounded-card bg-surface p-4">
        <dt className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
          LONGEST
        </dt>
        <dd className="font-display text-[34px] leading-none font-extrabold">
          {streak.best}{" "}
          <span className="text-base text-muted-foreground uppercase">
            {unit(streak.best)}
          </span>
        </dd>
      </div>
    </dl>
  );
}
