import type { Metadata } from "next";

import { MonthCalendar } from "@/components/plan/month-calendar";
import { PlanColumn, PlanHeader } from "@/components/plan/plan-header";
import { requireAppUser } from "@/lib/auth/session";
import { userToday } from "@/lib/dates/user-today";
import { monthParam } from "@/lib/plan/month-param";
import { getPlanOccurrences } from "@/lib/plan/queries";
import { monthGrid, monthRange } from "@/lib/rules/plan/month-grid";

export const metadata: Metadata = { title: "Calendar · Plan" };

/** The month on its own screen, with taller days; a day opens its Day view. */
export default async function PlanCalendarPage({
  searchParams,
}: PageProps<"/plan/calendar">) {
  const user = await requireAppUser();
  const today = userToday(user);
  const month = monthParam((await searchParams).month, today);
  const range = monthRange(month);
  const occurrences = await getPlanOccurrences(user.id, range.from, range.to);

  return (
    <>
      <PlanHeader user={user} />
      <PlanColumn>
        <h1 className="sr-only">Calendar</h1>
        <MonthCalendar
          month={month}
          weeks={monthGrid(month, occurrences, today)}
          basePath="/plan/calendar"
          size="full"
        />
      </PlanColumn>
    </>
  );
}
