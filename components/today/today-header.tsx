import Link from "next/link";

import { SpaceHeader } from "@/components/spaces/space-header";
import { formatDayLabel, formatWeekLabel } from "@/lib/format";
import type { IsoDate } from "@/lib/dates/iso-date";
import { getTodayWeek, getWeekNeedsSetup } from "@/lib/planning/today";

export function TodayHeader({
  userId,
  today,
  initial,
  children,
}: {
  userId: string;
  today: IsoDate;
  /** first letter of the name, for the Settings button */
  initial: string;
  /** the week's "n of m sessions", streamed in */
  children: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3.5">
      <SpaceHeader
        space="health"
        userId={userId}
        today={today}
        initial={initial}
      />
      <div className="flex items-center justify-between gap-3">
        <time
          dateTime={today}
          className="font-display text-lg font-bold tracking-[0.06em] text-muted-foreground"
        >
          {formatDayLabel(today)}
        </time>
        <span className="text-[13px] whitespace-nowrap text-muted-foreground">
          {formatWeekLabel(today)}
          {children}
        </span>
      </div>
    </header>
  );
}

/**
 * " · 2 of 5 sessions" from the week's plan and finished sessions, or a link to the
 * template when nothing can be planned yet.
 */
export async function WeekSessions({ today }: { today: IsoDate }) {
  const [{ progress }, needsSetup] = await Promise.all([
    getTodayWeek(today),
    getWeekNeedsSetup(today),
  ]);
  if (needsSetup) {
    return (
      <>
        {" · "}
        <Link
          href="/calendar/template"
          className="font-semibold text-foreground underline underline-offset-2"
        >
          Set up week
        </Link>
      </>
    );
  }
  return (
    <>
      {" "}
      · {progress.done} of {progress.total} sessions
    </>
  );
}
