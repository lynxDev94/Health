import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { requireAppUser } from "@/lib/auth/session";
import { addDays } from "@/lib/dates/iso-date-math";
import type { IsoDate } from "@/lib/dates/iso-date";
import { formatDayTitle, formatMonthName, itemCount } from "@/lib/plan/format";
import { getPlanOccurrences } from "@/lib/plan/queries";

import { DayView } from "./day-view";

/** The Day view screen (25b): < day > and the day's hours. */
export async function DayScreen({ date }: { date: IsoDate }) {
  const user = await requireAppUser();
  const occurrences = await getPlanOccurrences(user.id, date, date);

  return (
    <div className="flex flex-col gap-4 md:max-w-2xl">
      <header className="flex items-center justify-between gap-2">
        <DayLink href={`/plan/day/${addDays(date, -1)}`} label="Previous day">
          <ChevronLeft size={20} aria-hidden="true" />
        </DayLink>
        <div className="flex min-w-0 flex-col items-center text-center">
          <h1 className="font-display text-[30px] leading-none font-extrabold">
            {formatDayTitle(date)}
          </h1>
          <p className="text-xs text-muted-foreground">
            {formatMonthName(date)} · {itemCount(occurrences.length)}
          </p>
        </div>
        <DayLink href={`/plan/day/${addDays(date, 1)}`} label="Next day">
          <ChevronRight size={20} aria-hidden="true" />
        </DayLink>
      </header>
      <DayView
        key={date}
        date={date}
        occurrences={occurrences}
        timeZone={user.timezone}
      />
      <p className="text-center text-xs text-muted-foreground">
        Tap an empty hour to add something there
      </p>
    </div>
  );
}

function DayLink({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted"
    >
      {children}
    </Link>
  );
}
