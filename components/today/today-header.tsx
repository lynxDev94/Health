import { formatDayLabel, formatWeekLabel } from "@/lib/format";
import type { IsoDate } from "@/lib/dates/iso-date";
import { getTodayWeek } from "@/lib/planning/today";

export function TodayHeader({
  today,
  children,
}: {
  today: IsoDate;
  /** the week's "n of m sessions", streamed in */
  children: React.ReactNode;
}) {
  return (
    <header className="flex items-center justify-between">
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
    </header>
  );
}

/** " · 2 of 5 sessions" from the week's plan and finished sessions. */
export async function WeekSessions({ today }: { today: IsoDate }) {
  const { progress } = await getTodayWeek(today);
  return (
    <>
      {" "}
      · {progress.done} of {progress.total} sessions
    </>
  );
}
