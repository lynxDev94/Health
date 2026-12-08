import { Check } from "lucide-react";

import { FAMILY_LABELS } from "@/lib/planning/constants";
import { FAMILIES } from "@/lib/rules/planning/types";
import type { WeeklyProgress } from "@/lib/rules/planning/weekly-progress";
import { cn } from "@/lib/utils";

/** Done this week vs the targets, and which families the plan covers. */
export function TargetsSummary({ progress }: { progress: WeeklyProgress }) {
  const stats = [
    { label: "STRENGTH", count: progress.sessions.strength },
    { label: "CONDITIONING", count: progress.sessions.conditioning },
    { label: "MOBILITY", count: progress.sessions.mobility },
    { label: "LOAD", count: progress.load },
  ];
  return (
    <section
      aria-label="Weekly targets"
      className="grid grid-cols-2 gap-2.5 rounded-[18px] bg-surface p-3.5"
    >
      {stats.map(({ label, count }) => (
        <div key={label}>
          <p className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
            {label}
          </p>
          <p className="font-display text-[28px] leading-tight font-extrabold">
            {count.done}
            <span className="text-base text-muted-foreground">
              /{count.target}
            </span>
          </p>
        </div>
      ))}
      <div className="col-span-full flex flex-wrap gap-1.5 text-xs text-foreground-soft">
        <span className="rounded-[10px] border border-track px-2 py-1">
          Plan covers
        </span>
        {FAMILIES.map((family) => {
          const f = progress.families[family];
          const covered = f.projected >= f.target;
          return (
            <span
              key={family}
              className={cn(
                "flex items-center gap-1 rounded-[10px] bg-muted px-2 py-1",
                covered && "text-foreground",
              )}
            >
              {FAMILY_LABELS[family]} ×{f.projected}
              {covered ? (
                <Check size={12} strokeWidth={3} aria-label="covered" />
              ) : (
                <span className="text-muted-foreground">/{f.target}</span>
              )}
            </span>
          );
        })}
      </div>
    </section>
  );
}
