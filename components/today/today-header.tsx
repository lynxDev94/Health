import { formatDayLabel, formatWeekLabel } from "@/lib/format";
import type { IsoDate } from "@/lib/dates/iso-date";

type TodayHeaderProps = {
  today: IsoDate;
  sessionsDone: number;
  sessionsTarget: number;
};

export function TodayHeader({
  today,
  sessionsDone,
  sessionsTarget,
}: TodayHeaderProps) {
  return (
    <header className="flex items-center justify-between">
      <time
        dateTime={today}
        className="font-display text-lg font-bold tracking-[0.06em] text-muted-foreground"
      >
        {formatDayLabel(today)}
      </time>
      <span className="text-[13px] text-muted-foreground">
        {formatWeekLabel(today)} · {sessionsDone} of {sessionsTarget} sessions
      </span>
    </header>
  );
}
