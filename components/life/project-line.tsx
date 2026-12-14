import { TriangleAlert } from "lucide-react";

import type { IsoDate } from "@/lib/dates/iso-date";
import { aimLabel, plural } from "@/lib/life/format";
import type { LifeProject } from "@/lib/life/queries";
import type { ProjectStats } from "@/lib/rules/gtd/lists";

/**
 * "2 next · 4/9 done · by 31 Dec", the warning when an active project is stuck, or
 * "Paused · 3 tasks" for a Someday project. A Done project shows only its progress.
 */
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
  const lead = leadPart(project, stats);
  return (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-1 text-[13px] text-muted-foreground">
      {lead ? (
        <>
          {lead}
          <span aria-hidden="true">·</span>
        </>
      ) : null}
      {parts.join(" · ")}
    </p>
  );
}

function leadPart(project: LifeProject, stats: ProjectStats) {
  if (stats.noNextAction)
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-warning">
        <TriangleAlert size={14} aria-hidden="true" />
        No next action
      </span>
    );
  if (stats.paused)
    return (
      <span>
        {stats.open === 0 ? "Paused" : `Paused · ${plural(stats.open, "task")}`}
      </span>
    );
  if (project.status === "done") return null;
  return <span>{stats.next} next</span>;
}
