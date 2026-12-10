"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";

import { reorderProjects } from "@/app/(app)/life/projects/actions";
import { showUndoToast } from "@/components/ui/undo-toast";
import { type AreaFilter, NO_AREA } from "@/lib/life/area-filter";
import {
  PROJECT_STATUS_LABELS,
  type ProjectStatus,
} from "@/lib/life/constants";
import { moveBy, projectsInScope, reconcileOrder } from "@/lib/life/order";

import { MoveButton } from "./move-button";

type Sibling = { id: string; status: ProjectStatus; areaId: string | null };

/**
 * Move up / Move down in Project options: the keyboard way to drag the project's card.
 * It moves among the cards the Projects screen shows (same status, and this device's
 * area filter when the project is in it), saving at once with Undo.
 */
export function MoveProject({
  projectId,
  projectName,
  projects,
  areas,
  filter: stored,
}: {
  projectId: string;
  projectName: string;
  /** every project, in their order */
  projects: Sibling[];
  areas: { id: string; name: string }[];
  /** this device's Projects area filter (cookie) */
  filter: AreaFilter;
}) {
  const project = projects.find((p) => p.id === projectId);
  const area =
    project && stored !== null && inArea(project, stored) ? stored : null;
  const serverOrder = project
    ? projectsInScope(projects, { status: project.status, area })
    : [];
  const serverKey = serverOrder.join(",");
  // A move not back from the server yet; once all are back, the server's order wins
  // (Back's kept page then shows a reorder made on Projects meanwhile).
  const [local, setLocal] = useState<{ key: string; order: string[] } | null>(
    null,
  );
  const [inFlight, setInFlight] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const [moved, setMoved] = useState("");
  if (local && local.key !== serverKey && inFlight === 0) setLocal(null);
  const visible = local
    ? reconcileOrder(local.order, serverOrder)
    : serverOrder;
  const index = visible.indexOf(projectId);
  if (!project || visible.length < 2 || index < 0) return null;
  const status = PROJECT_STATUS_LABELS[project.status];
  const areaName =
    area === NO_AREA
      ? "No area"
      : (areas.find((a) => a.id === area)?.name ?? null);
  const label = areaName ? `${areaName} · ${status}` : `${status} projects`;

  async function save(next: string[]) {
    setLocal({ key: serverKey, order: next });
    setInFlight((count) => count + 1);
    try {
      return await reorderProjects(next);
    } finally {
      setInFlight((count) => count - 1);
    }
  }

  async function move(delta: -1 | 1) {
    setFailed(null);
    const previous = visible;
    const next = moveBy(previous, projectId, delta);
    if (!next) return;
    setMoved(
      `Moved to ${next.indexOf(projectId) + 1} of ${next.length} in ${label}.`,
    );
    const result = await save(next);
    if (!result.ok) {
      setLocal(null);
      setMoved("");
      setFailed(result.error);
      return;
    }
    showUndoToast(`Moved: ${projectName}`, () => save(previous));
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-[13px] font-semibold text-muted-foreground">
          {index + 1} of {visible.length} in {label}
        </span>
        <MoveButton
          onClick={() => void move(-1)}
          disabled={index === 0}
          icon={<ArrowUp size={18} aria-hidden="true" />}
        >
          Move up
        </MoveButton>
        <MoveButton
          onClick={() => void move(1)}
          disabled={index === visible.length - 1}
          icon={<ArrowDown size={18} aria-hidden="true" />}
        >
          Move down
        </MoveButton>
      </div>
      <p role="status" className="sr-only">
        {moved}
      </p>
      {failed ? (
        <p role="alert" className="text-[13px] font-semibold text-destructive">
          {failed}
        </p>
      ) : null}
    </div>
  );
}

function inArea(project: Sibling, filter: string): boolean {
  return filter === NO_AREA
    ? project.areaId === null
    : project.areaId === filter;
}
