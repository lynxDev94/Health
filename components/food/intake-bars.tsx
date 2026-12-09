import Link from "next/link";

import type { IsoDate } from "@/lib/dates/iso-date";
import { formatNumber } from "@/lib/format-number";
import { type TrendDayState } from "@/lib/rules/nutrition/trends";
import { cn } from "@/lib/utils";

export type IntakeBar = {
  date: IsoDate;
  value: number;
  state: TrendDayState;
  /** "Tue 8 Dec" */
  label: string;
};

/** "Not fully logged": an outline, not a fill, so it reads as partial in both themes. */
export const INCOMPLETE_BAR_CLASS =
  "border-2 border-b-0 border-dashed border-muted-foreground";

const WEEKDAY_INITIALS = ["M", "T", "W", "T", "F", "S", "S"] as const;

/**
 * Daily bars against a dashed target line, one measure per chart. Each past day is a
 * full-height link to that day (on one chart per pair, so keyboards don't tab twice);
 * "not fully logged" days are a dashed outline.
 */
export function IntakeBars({
  title,
  unit,
  bars,
  target,
  tone,
  weekdays,
  linkDays,
}: {
  title: string;
  unit: string;
  bars: readonly IntakeBar[];
  target: number | null;
  tone: "foreground" | "primary";
  /** Label every column M–S (the week view); otherwise only the first and last date. */
  weekdays: boolean;
  /** Each past day opens in the Day tab; off for the second chart of a pair. */
  linkDays: boolean;
}) {
  const highest = Math.max(target ?? 0, ...bars.map((bar) => bar.value));
  // Headroom above the target, so a day on target doesn't touch the top.
  const scale = highest > 0 ? highest * 1.1 : 1;
  const targetPercent = target ? (target / scale) * 100 : null;
  const narrow = bars.length > 14;

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="flex items-baseline justify-between text-[13px]">
        <span className="font-semibold">{title}</span>
        {target ? (
          <span className="text-muted-foreground">
            Target {formatNumber(target)} {unit}
          </span>
        ) : null}
      </figcaption>
      <div className="relative h-36">
        {targetPercent !== null ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-dashed border-foreground"
            style={{ bottom: `${targetPercent}%` }}
          />
        ) : null}
        <ol
          className={cn(
            "flex h-full items-stretch border-b border-border",
            narrow ? "gap-px" : "gap-0.5",
          )}
        >
          {bars.map((bar) => (
            <li key={bar.date} className="flex min-w-0 flex-1">
              <BarColumn
                bar={bar}
                unit={unit}
                heightPercent={(bar.value / scale) * 100}
                tone={tone}
                narrow={narrow}
                link={linkDays}
              />
            </li>
          ))}
        </ol>
      </div>
      {weekdays ? (
        <div
          aria-hidden="true"
          className="flex gap-0.5 text-center text-[11px] text-muted-foreground"
        >
          {bars.map((bar, index) => (
            <span key={bar.date} className="flex-1">
              {WEEKDAY_INITIALS[index % 7]}
            </span>
          ))}
        </div>
      ) : (
        <div
          aria-hidden="true"
          className="flex justify-between text-[11px] text-muted-foreground"
        >
          <span>{bars[0]?.label}</span>
          <span>{bars.at(-1)?.label}</span>
        </div>
      )}
    </figure>
  );
}

function BarColumn({
  bar,
  unit,
  heightPercent,
  tone,
  narrow,
  link,
}: {
  bar: IntakeBar;
  unit: string;
  heightPercent: number;
  tone: "foreground" | "primary";
  narrow: boolean;
  link: boolean;
}) {
  const description =
    bar.state === "future"
      ? `${bar.label}: upcoming`
      : bar.state === "empty"
        ? `${bar.label}: nothing logged`
        : `${bar.label}: ${formatNumber(Math.round(bar.value))} ${unit}${bar.state === "incomplete" ? ", not fully logged" : ""}`;
  const fill = (
    <span
      className={cn(
        "mt-auto w-full",
        narrow ? "rounded-t-[2px]" : "rounded-t-[4px]",
        bar.state === "incomplete"
          ? INCOMPLETE_BAR_CLASS
          : tone === "primary"
            ? "bg-primary"
            : "bg-foreground-soft",
      )}
      style={{ height: `${Math.min(heightPercent, 100)}%` }}
    />
  );

  if (bar.state === "future" || !link) {
    return (
      <span className="flex w-full" aria-label={description} role="img">
        {bar.state === "future" || bar.state === "empty" ? null : fill}
      </span>
    );
  }
  return (
    <Link
      href={`/food?date=${bar.date}`}
      // Up to 90 day links: prefetching each would flood a phone connection.
      prefetch={false}
      aria-label={description}
      className="flex w-full rounded-t-[4px] hover:bg-muted focus-visible:bg-muted"
    >
      {bar.state === "empty" ? null : fill}
    </Link>
  );
}
