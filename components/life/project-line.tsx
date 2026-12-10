import { TriangleAlert } from "lucide-react";

import type { IsoDate } from "@/lib/dates/iso-date";
import { aimLabel } from "@/lib/life/format";
import type { LifeProject } from "@/lib/life/queries";
import type { ProjectStats } from "@/lib/rules/gtd/lists";

/** "2 next · 4/9 done · by 31 Dec", or the warning when an active project is stuck. */
export function ProjectLine({
  project,
  stats,
  today,
}: {
  project: LifeProject;
  stats: ProjectStats;
  today: IsoDate;
}) {
  const parts = [
    `${stats.done}/${stats.total} done`,
    project.targetDate ? aimLabel(project.targetDate, today) : null,
  ].filter(Boolean);
  return (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-1 text-[13px] text-muted-foreground">
      {stats.noNextAction ? (
        <span className="inline-flex items-center gap-1 font-semibold text-warning">
          <TriangleAlert size={14} aria-hidden="true" />
          No next action
        </span>
      ) : (
        <span>{stats.next} next</span>
      )}
      <span aria-hidden="true">·</span>
      {parts.join(" · ")}
    </p>
  );
}
