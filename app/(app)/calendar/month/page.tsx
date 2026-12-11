import type { Metadata } from "next";

import {
  CalendarHeader,
  PeriodNav,
} from "@/components/calendar/calendar-header";
import { MonthGrid, StatTile } from "@/components/calendar/month-grid";
import { requireAppUser } from "@/lib/auth/session";
import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import { userToday } from "@/lib/dates/user-today";
import { getHabitsData } from "@/lib/habits/queries";
import { MAX_WEEKS_AHEAD } from "@/lib/planning/constants";
import { ensurePlan, ensureProgram } from "@/lib/planning/ensure";
import { getFinishedRange, getPlannedRange } from "@/lib/planning/queries";
import {
  monthCells,
  monthGridRange,
  monthSessionCounts,
  nextMonth,
  previousMonth,
} from "@/lib/planning/view-model";
import { indexLogs } from "@/lib/rules/habits/log-index";
import { habitDoneShare } from "@/lib/rules/habits/share";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Calendar · Health" };

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export default async function CalendarMonthPage({
  searchParams,
}: PageProps<"/calendar/month">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const thisMonth = today.slice(0, 7);
  const lastPlannable = addDays(startOfIsoWeek(today), 7 * MAX_WEEKS_AHEAD + 6);

  const { month: param } = await searchParams;
  const requested =
    typeof param === "string" && MONTH_PATTERN.test(param) ? param : thisMonth;
  const month =
    requested > lastPlannable.slice(0, 7)
      ? lastPlannable.slice(0, 7)
      : requested;
  const { from, to } = monthGridRange(month);

  const supabase = await createClient();
  // Plan the weeks of the grid that are not in the past (and not too far ahead).
  const programId = await ensureProgram(supabase);
  const weeks: string[] = [];
  for (let week = from; week <= to; week = addDays(week, 7)) {
    if (addDays(week, 6) >= today && week <= lastPlannable) weeks.push(week);
  }
  await Promise.all(
    weeks.map((week) => ensurePlan(supabase, week, today, programId)),
  );

  const [planned, finished, habits] = await Promise.all([
    getPlannedRange(supabase, from, to, { fresh: true }),
    getFinishedRange(supabase, from, to),
    getHabitsData(user.id, today),
  ]);

  const cells = monthCells({ month, planned, finished, today });
  const counts = monthSessionCounts(month, planned, finished);
  const load = finished
    .filter((s) => s.date.startsWith(month))
    .reduce((sum, s) => sum + s.load, 0);
  const monthEnd = addDays(`${nextMonth(month)}-01`, -1);
  const habitsTo = monthEnd < today ? monthEnd : today;
  const habitShare =
    `${month}-01` <= today
      ? habitDoneShare(
          habits.habits,
          indexLogs(habits.logs),
          `${month}-01`,
          habitsTo,
        )
      : null;

  return (
    <div className="flex flex-col gap-6">
      <CalendarHeader view="month" />
      <PeriodNav
        unit="month"
        label={monthLabel(month)}
        previousHref={`/calendar/month?month=${previousMonth(month)}`}
        nextHref={
          month < lastPlannable.slice(0, 7)
            ? `/calendar/month?month=${nextMonth(month)}`
            : null
        }
      />
      <MonthGrid cells={cells} />
      <section aria-label="Month stats" className="grid grid-cols-3 gap-2">
        <StatTile
          label="SESSIONS"
          value={String(counts.done)}
          suffix={`of ${counts.planned} planned`}
        />
        <StatTile label="LOAD" value={String(load)} suffix="minutes × effort" />
        <StatTile
          label="HABITS"
          value={habitShare === null ? "–" : `${habitShare}%`}
          suffix="done"
        />
      </section>
    </div>
  );
}

function monthLabel(month: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(new Date(`${month}-01T00:00:00Z`))
    .toUpperCase();
}
