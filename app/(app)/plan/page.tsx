import type { Metadata } from "next";

import { MonthCalendar } from "@/components/plan/month-calendar";
import { OccurrenceRow } from "@/components/plan/occurrence-row";
import { PlanColumn, PlanHeader } from "@/components/plan/plan-header";
import { UpcomingList } from "@/components/plan/upcoming-list";
import { requireAppUser } from "@/lib/auth/session";
import { addDays } from "@/lib/dates/iso-date-math";
import { userToday } from "@/lib/dates/user-today";
import { formatItemTime, formatTodayLabel, itemCount } from "@/lib/plan/format";
import { monthParam } from "@/lib/plan/month-param";
import { getPlanOccurrences } from "@/lib/plan/queries";
import { monthGrid, monthRange } from "@/lib/rules/plan/month-grid";
import { UPCOMING_MORE_DAYS, upcoming } from "@/lib/rules/plan/upcoming";

export const metadata: Metadata = { title: "Today · Plan" };

/** Plan's start screen (25a): today's items, the month, and what's coming up. */
export default async function PlanHomePage({
  searchParams,
}: PageProps<"/plan">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const month = monthParam((await searchParams).month, today);
  const range = monthRange(month);
  const [monthItems, soon] = await Promise.all([
    getPlanOccurrences(user.id, range.from, range.to),
    getPlanOccurrences(user.id, today, addDays(today, UPCOMING_MORE_DAYS)),
  ]);
  const todays = soon.filter((occurrence) => occurrence.day === today);

  return (
    <>
      <PlanHeader user={user} />
      <PlanColumn>
        <section aria-labelledby="plan-today" className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <h1
              id="plan-today"
              className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
            >
              TODAY · {formatTodayLabel(today)}
            </h1>
            <span className="text-xs text-muted-foreground">
              {itemCount(todays.length)}
            </span>
          </div>
          {todays.length === 0 ? (
            <p className="rounded-2xl bg-surface px-4 py-4 text-sm text-muted-foreground">
              Nothing planned today. Tap + to add something.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {todays.map((occurrence) => (
                <OccurrenceRow
                  key={occurrence.item.id}
                  occurrence={occurrence}
                  when={formatItemTime(occurrence.item)}
                />
              ))}
            </ul>
          )}
        </section>
        <MonthCalendar
          month={month}
          weeks={monthGrid(month, monthItems, today)}
          basePath="/plan"
        />
        <UpcomingList upcoming={upcoming(soon, today)} />
      </PlanColumn>
    </>
  );
}
