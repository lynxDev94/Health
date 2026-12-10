import type { Metadata } from "next";
import Link from "next/link";

import {
  CalendarHeader,
  PeriodNav,
} from "@/components/calendar/calendar-header";
import { TargetsSummary } from "@/components/calendar/targets-summary";
import { WeekList } from "@/components/calendar/week-list";
import { requireAppUser } from "@/lib/auth/session";
import { isoWeekNumber } from "@/lib/dates/iso-date";
import { isoDateSchema } from "@/lib/dates/iso-date-schema";
import { addDays, startOfIsoWeek } from "@/lib/dates/iso-date-math";
import { userToday } from "@/lib/dates/user-today";
import { MAX_WEEKS_AHEAD } from "@/lib/planning/constants";
import { getLoadInRange } from "@/lib/planning/queries";
import { weekRows } from "@/lib/planning/view-model";
import { loadWeek } from "@/lib/planning/week";
import { loadStatus } from "@/lib/rules/planning/load-status";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Calendar · Health" };

export default async function CalendarWeekPage({
  searchParams,
}: PageProps<"/calendar">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const currentWeek = startOfIsoWeek(today);
  const lastWeek = addDays(currentWeek, 7 * MAX_WEEKS_AHEAD);

  const { week } = await searchParams;
  const parsed = isoDateSchema.safeParse(week);
  const requested = parsed.success ? startOfIsoWeek(parsed.data) : currentWeek;
  const weekStart = requested > lastWeek ? lastWeek : requested;

  const supabase = await createClient();
  // Compare with the week before only once it's over (not for future weeks).
  const previousWeekOver = addDays(weekStart, -1) < today;
  const [data, lastWeekLoad] = await Promise.all([
    loadWeek(supabase, weekStart, today),
    previousWeekOver
      ? getLoadInRange(supabase, addDays(weekStart, -7), addDays(weekStart, -1))
      : null,
  ]);
  const load = loadStatus({
    projected: data.progress.load.projected,
    lastWeek: lastWeekLoad,
    target: data.progress.load.target,
  });
  const rows = weekRows({
    weekStart,
    planned: data.planned,
    finished: data.finished,
    today,
  });

  return (
    <div className="flex flex-col gap-6">
      <CalendarHeader view="week" />
      <PeriodNav
        unit="week"
        label={rangeLabel(weekStart)}
        sublabel={`Week ${isoWeekNumber(weekStart)}${relative(weekStart, currentWeek)}`}
        previousHref={`/calendar?week=${addDays(weekStart, -7)}`}
        nextHref={
          weekStart < lastWeek
            ? `/calendar?week=${addDays(weekStart, 7)}`
            : null
        }
      />
      <TargetsSummary progress={data.progress} load={load} />
      <WeekList rows={rows} />
      <Link
        href="/calendar/template"
        className="flex h-13 items-center justify-center rounded-button border border-track text-base font-semibold hover:bg-muted lg:self-start lg:px-8"
      >
        Edit template
      </Link>
    </div>
  );
}

function relative(weekStart: string, currentWeek: string): string {
  if (weekStart === currentWeek) return " · this week";
  if (weekStart === addDays(currentWeek, 7)) return " · next week";
  if (weekStart === addDays(currentWeek, -7)) return " · last week";
  return "";
}

/** "7 – 13 December", or "29 December – 4 January" across months. */
function rangeLabel(weekStart: string): string {
  const end = addDays(weekStart, 6);
  const day = (d: string) => Number(d.slice(8, 10));
  const month = (d: string) =>
    new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(
      new Date(`${d}T00:00:00Z`),
    );
  return month(weekStart) === month(end)
    ? `${day(weekStart)} – ${day(end)} ${month(end)}`
    : `${day(weekStart)} ${month(weekStart)} – ${day(end)} ${month(end)}`;
}
