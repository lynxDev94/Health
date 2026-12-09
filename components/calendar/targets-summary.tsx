import { Check, Info } from "lucide-react";

import { MUSCLE_GROUP_LABELS } from "@/lib/planning/constants";
import { loadStatusText } from "@/lib/planning/load-text";
import type { LoadStatus } from "@/lib/rules/planning/load-status";
import { FAMILIES } from "@/lib/rules/planning/types";
import type {
  Count,
  WeeklyProgress,
} from "@/lib/rules/planning/weekly-progress";
import { cn } from "@/lib/utils";

/** Done this week vs the targets, the training load, and the muscle groups covered. */
export function TargetsSummary({
  progress,
  load,
}: {
  progress: WeeklyProgress;
  load: LoadStatus;
}) {
  const status = loadStatusText(load);
  const sessions = [
    { label: "Strength sessions", count: progress.sessions.strength },
    { label: "Conditioning sessions", count: progress.sessions.conditioning },
    { label: "Mobility sessions", count: progress.sessions.mobility },
  ].filter(({ count }) => count.target > 0);
  const families = FAMILIES.filter(
    (family) => progress.families[family].target > 0,
  );
  const hasSessions = sessions.length > 0;
  const hasFamilies = families.length > 0;
  return (
    <section
      aria-label="Weekly targets"
      className={cn(
        "flex flex-col gap-5 rounded-[18px] bg-surface p-4 lg:grid lg:gap-0 lg:p-5",
        hasSessions && hasFamilies
          ? "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_minmax(0,3fr)]"
          : hasSessions
            ? "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
            : hasFamilies
              ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
              : "lg:grid-cols-1",
      )}
    >
      {hasSessions ? (
        <ul className="flex flex-col gap-2.5 lg:pr-6">
          {sessions.map(({ label, count }) => (
            <Row key={label} label={label} count={count} />
          ))}
        </ul>
      ) : null}

      {/* Dividers only towards the parts that are shown. */}
      <details
        className={cn(
          "group -my-1 border-border py-1 lg:my-0 lg:border-y-0 lg:py-0",
          hasSessions && "border-t lg:border-l lg:pl-6",
          hasFamilies && "border-b lg:border-r lg:pr-6",
          !hasSessions && !hasFamilies && "my-0 py-0",
        )}
      >
        <summary className="flex min-h-11 cursor-pointer list-none flex-col justify-center text-sm [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-3">
            <span className="shrink-0 font-semibold whitespace-nowrap">
              Training load
            </span>
            <span
              className={cn(
                "min-w-0 flex-1 truncate text-right font-semibold",
                load.level === "high" && "text-warning",
                load.level === "low" && "text-muted-foreground",
              )}
            >
              {status.level}
            </span>
            <Info
              size={16}
              aria-label="What is training load?"
              className="shrink-0 text-muted-foreground"
            />
          </span>
          {status.detail ? (
            <span className="pr-7 text-right text-xs text-muted-foreground">
              {status.detail}
            </span>
          ) : null}
        </summary>
        <p className="pb-2 text-[13px] text-muted-foreground">
          Each session counts its minutes × how hard it felt (1–10), added up
          over the week, with the rest of this week&apos;s plan included. High
          or low means more than 20% above or below last week (or your target
          when last week is empty). So far: {progress.load.done}, with the plan{" "}
          {progress.load.projected}.
        </p>
      </details>

      {hasFamilies ? (
        <div className="flex flex-col gap-2.5 lg:pl-6">
          <h3 className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
            MUSCLE GROUPS THIS WEEK
          </h3>
          <ul className="flex flex-col gap-2.5">
            {families.map((family) => (
              <Row
                key={family}
                label={MUSCLE_GROUP_LABELS[family]}
                count={progress.families[family]}
              />
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/** "Legs (hinge)   0 of 2 · +1 planned"; the check only once the target is done. */
function Row({ label, count }: { label: string; count: Count }) {
  const planned = count.projected - count.done;
  const done = count.target > 0 && count.done >= count.target;
  return (
    <li className="flex items-center gap-3 text-sm">
      <span className="shrink-0 whitespace-nowrap">{label}</span>
      <span className="min-w-0 flex-1 truncate text-right">
        <b className="font-semibold">
          {count.done} of {count.target}
        </b>
        {planned > 0 ? (
          <span className="text-muted-foreground"> · +{planned} planned</span>
        ) : null}
      </span>
      {done ? (
        <Check
          size={14}
          strokeWidth={3}
          role="img"
          aria-label="target done"
          className="shrink-0"
        />
      ) : (
        <span aria-hidden="true" className="w-3.5 shrink-0" />
      )}
    </li>
  );
}
