import type { Metadata } from "next";

import { MonthCalendar } from "@/components/plan/month-calendar";
import { OccurrenceRow } from "@/components/plan/occurrence-row";
import { PlanColumn, PlanHeader } from "@/components/plan/plan-header";
import { UpcomingList } from "@/components/plan/upcoming-list";
import { requireAppUser } from "@/lib/auth/session";
import type { IsoDate } from "@/lib/dates/iso-date";
import { addDays } from "@/lib/dates/iso-date-math";
import { userToday } from "@/lib/dates/user-today";
import { formatItemTime, formatTodayLabel, itemCount } from "@/lib/plan/format";
import { monthParam } from "@/lib/plan/month-param";
import { getPlanOccurrences } from "@/lib/plan/queries";
import { monthGrid, monthRange } from "@/lib/rules/plan/month-grid";
import { UPCOMING_MORE_DAYS, upcoming } from "@/lib/rules/plan/upcoming";

/** Up to the month before or after this one: still one small load. */
const NEAR_SPAN_DAYS = 75;

export const metadata: Metadata = { title: "Today · Plan" };

/**
 * The month on screen and the next two weeks: one load when they sit close together
 * (the usual case, this month), two when the month is far away.
 */
async function loadHome(
  userId: string,
  range: { from: IsoDate; to: IsoDate },
  today: IsoDate,
) {
  const soonEnd = addDays(today, UPCOMING_MORE_DAYS);
  const from = range.from < today ? range.from : today;
  const to = range.to > soonEnd ? range.to : soonEnd;
  if (addDays(from, NEAR_SPAN_DAYS) < to) {
    const [monthItems, soon] = await Promise.all([
      getPlanOccurrences(userId, range.from, range.to),
      getPlanOccurrences(userId, today, soonEnd),
    ]);
    return { monthItems, soon };
  }
  const all = await getPlanOccurrences(userId, from, to);
  return {
    monthItems: all.filter((o) => o.day >= range.from && o.day <= range.to),
    soon: all.filter((o) => o.day <= soonEnd && o.day >= today),
  };
}

/** Plan's start screen (25a): today's items, the month, and what's coming up. */
export default async function PlanHomePage({
  searchParams,
}: PageProps<"/plan">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const month = monthParam((await searchParams).month, today);
  const range = monthRange(month);
  const { monthItems, soon } = await loadHome(user.id, range, today);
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
