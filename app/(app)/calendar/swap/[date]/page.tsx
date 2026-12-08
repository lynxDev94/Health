import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { BackLink } from "@/components/calendar/back-link";
import { SwapChooser } from "@/components/calendar/swap-chooser";
import { requireAppUser } from "@/lib/auth/session";
import { isoDateSchema } from "@/lib/dates/iso-date";
import { todayInZone } from "@/lib/dates/today-in-zone";
import { getRoutines } from "@/lib/planning/queries";
import {
  parseSwapOption,
  swapOptionKey,
  swapReasonSchema,
} from "@/lib/planning/schema";
import { lastPlannedDate, nextRestDay } from "@/lib/planning/swap";
import { planLabel, weekdayName } from "@/lib/planning/view-model";
import { loadWeek } from "@/lib/planning/week";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Swap day · Health" };

export default async function SwapDayPage({
  params,
  searchParams,
}: PageProps<"/calendar/swap/[date]">) {
  const { date: param } = await params;
  const parsed = isoDateSchema.safeParse(param);
  if (!parsed.success) notFound();
  const date = parsed.data;

  const user = await requireAppUser();
  const today = todayInZone(user.timezone);
  if (date < today || date > lastPlannedDate(today)) {
    redirect(`/calendar?week=${date}`);
  }

  const supabase = await createClient();
  const [week, routines] = await Promise.all([
    loadWeek(supabase, date, today),
    getRoutines(supabase),
  ]);
  const day = week.planned.find((row) => row.date === date);
  if (!day) notFound();
  const moveTo = nextRestDay(week.planned, date, today);

  const query = await searchParams;
  const option = parseSwapOption(
    typeof query.option === "string" ? query.option : undefined,
  );
  const reason = swapReasonSchema.safeParse(query.reason);
  const minutes = Number(query.minutes);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-2">
        <BackLink
          href={`/calendar?week=${week.weekStart}`}
          label="Back to calendar"
        />
        <h1 className="font-display text-[30px] leading-none font-extrabold uppercase">
          Swap {weekdayName(date)}
        </h1>
      </header>
      <section aria-label="Planned" className="rounded-[18px] bg-surface p-3.5">
        <p className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
          PLANNED
        </p>
        <p className="text-base font-semibold text-muted-foreground line-through">
          {planLabel(day)}
          {day.type && day.minutes && day.routineName
            ? ` · ${day.minutes} min`
            : null}
        </p>
      </section>
      <SwapChooser
        date={date}
        routines={routines.map((r) => ({
          id: r.id,
          name: r.name,
          type: r.type,
          families: r.families,
          exerciseCount: r.exercises.length,
        }))}
        plannedRoutineId={day.routineId}
        plannedMinutes={day.minutes}
        isRestDay={day.type === null}
        moveTo={
          moveTo
            ? { date: moveTo.date, weekday: weekdayName(moveTo.date) }
            : null
        }
        initial={{
          option: option ? swapOptionKey(option) : null,
          reason: reason.success ? reason.data : null,
          minutes:
            Number.isInteger(minutes) && minutes >= 5 && minutes <= 300
              ? minutes
              : null,
        }}
      />
    </div>
  );
}
