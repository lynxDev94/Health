import Link from "next/link";

import { cn } from "@/lib/utils";

/** Title with the Week / Month switch (links, so each view has its own URL). */
export function CalendarHeader({ view }: { view: "week" | "month" }) {
  const tab = (active: boolean) =>
    cn(
      "flex h-11 items-center rounded-full px-4 text-[13px]",
      active
        ? "bg-inverse font-bold text-inverse-foreground"
        : "font-semibold text-muted-foreground",
    );
  return (
    <header className="flex items-center justify-between">
      <h1 className="font-display text-[34px] leading-none font-extrabold">
        CALENDAR
      </h1>
      <nav
        aria-label="Calendar view"
        className="flex gap-0.5 rounded-full bg-surface p-1"
      >
        <Link
          href="/calendar"
          aria-current={view === "week" ? "page" : undefined}
          className={tab(view === "week")}
        >
          Week
        </Link>
        <Link
          href="/calendar/month"
          aria-current={view === "month" ? "page" : undefined}
          className={tab(view === "month")}
        >
          Month
        </Link>
      </nav>
    </header>
  );
}

/** Previous / next arrows around a centred label. */
export function PeriodNav({
  label,
  sublabel,
  previousHref,
  nextHref,
  unit,
}: {
  label: string;
  sublabel?: string;
  previousHref: string;
  nextHref: string | null;
  unit: "week" | "month";
}) {
  const arrow =
    "flex size-11 items-center justify-center rounded-full border border-track";
  return (
    <div className="flex items-center justify-between">
      <Link
        href={previousHref}
        aria-label={`Previous ${unit}`}
        className={arrow}
      >
        <ChevronLeftIcon />
      </Link>
      <div className="text-center">
        <p className="text-[15px] font-bold">{label}</p>
        {sublabel ? (
          <p className="text-xs text-muted-foreground">{sublabel}</p>
        ) : null}
      </div>
      {nextHref ? (
        <Link href={nextHref} aria-label={`Next ${unit}`} className={arrow}>
          <ChevronRightIcon />
        </Link>
      ) : (
        <span className="size-11" aria-hidden="true" />
      )}
    </div>
  );
}

function ChevronLeftIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}
