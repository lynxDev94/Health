"use client";

import { Plus } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { reorderProjects } from "@/app/(app)/life/projects/actions";
import { SegmentLink } from "@/components/food/food-log-tabs";
import {
  type AreaFilter,
  NO_AREA,
  saveAreaFilter,
  validAreaFilter,
} from "@/lib/life/area-filter";
import {
  PROJECT_STATUS_LABELS,
  PROJECT_STATUSES,
  type ProjectStatus,
} from "@/lib/life/constants";
import type { LifeArea } from "@/lib/life/queries";
import { cn } from "@/lib/utils";

import { EmptyState } from "./empty-state";
import { SortableList } from "./sortable-list";

// Loaded on first "New area": most visits never open it.
const NewAreaSheet = dynamic(
  () => import("./new-area-sheet").then((m) => m.NewAreaSheet),
  { ssr: false },
);

export type BoardProject = {
  id: string;
  name: string;
  status: ProjectStatus;
  areaId: string | null;
};

export type BoardCard = {
  id: string;
  name: string;
  areaId: string | null;
  /** open next actions, for the area tile */
  next: number;
  node: ReactNode;
};

/**
 * Projects (18a + 21a): area tiles that filter the list (tap again for all), the status
 * tabs, and the projects of that status and area, in their order (long-press to drag).
 */
export function ProjectsBoard({
  areas,
  projects,
  status,
  cards,
  initialFilter,
}: {
  areas: LifeArea[];
  /** every project, for the counts */
  projects: BoardProject[];
  status: ProjectStatus;
  /** the projects of `status`, in their order */
  cards: BoardCard[];
  /** this device's saved filter (cookie), so the first render is already filtered */
  initialFilter: AreaFilter;
}) {
  const [stored, setStored] = useState(initialFilter);
  const [creating, setCreating] = useState(false);
  const hasNoArea =
    areas.length > 0 && projects.some((project) => project.areaId === null);
  const filter = validAreaFilter(
    stored,
    areas.map((a) => a.id),
    hasNoArea,
  );
  const area = areas.find((a) => a.id === filter) ?? null;
  const inFilter = (areaId: string | null) =>
    filter === null ||
    (filter === NO_AREA ? areaId === null : areaId === filter);
  const shown = cards.filter((card) => inFilter(card.areaId));
  const filterName = area ? area.name : filter === NO_AREA ? "No area" : null;

  function choose(next: AreaFilter) {
    setStored(next);
    saveAreaFilter(next);
  }

  function toggle(next: AreaFilter) {
    choose(filter === next ? null : next);
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
          AREAS
        </span>
        <Link
          href="/life/projects/areas"
          className="flex min-h-11 items-center px-1 text-[13px] font-semibold text-primary"
        >
          Edit
        </Link>
      </div>
      <ul className="grid grid-cols-2 gap-2.5">
        {areas.map((a) => (
          <li key={a.id}>
            <AreaTile
              name={a.name}
              color={a.color}
              selected={filter === a.id}
              line={tileLine(cards, a.id, projects, status)}
              onClick={() => toggle(a.id)}
            />
          </li>
        ))}
        {hasNoArea ? (
          <li>
            <AreaTile
              name="No area"
              color={null}
              selected={filter === NO_AREA}
              line={tileLine(cards, null, projects, status)}
              onClick={() => toggle(NO_AREA)}
            />
          </li>
        ) : null}
        <li>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex h-19 w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-track text-sm font-semibold text-foreground-soft"
          >
            <Plus size={16} aria-hidden="true" />
            New area
          </button>
        </li>
      </ul>
      {creating ? (
        <NewAreaSheet
          open
          onClose={() => setCreating(false)}
          areas={areas}
          onCreated={(areaId) => choose(areaId)}
        />
      ) : null}
      <nav aria-label="Project status">
        <ul className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
          {PROJECT_STATUSES.map((option) => (
            <li key={option}>
              <SegmentLink
                href={
                  option === "active"
                    ? "/life/projects"
                    : `/life/projects?status=${option}`
                }
                current={option === status}
              >
                {PROJECT_STATUS_LABELS[option]}{" "}
                {
                  projects.filter(
                    (p) => p.status === option && inFilter(p.areaId),
                  ).length
                }
              </SegmentLink>
            </li>
          ))}
        </ul>
      </nav>
      {filterName ? (
        <div className="mt-1 flex items-center justify-between gap-3">
          <h2 className="flex min-w-0 items-center gap-2 text-[13px] font-extrabold tracking-[0.08em] uppercase">
            <span
              aria-hidden="true"
              style={area ? { backgroundColor: area.color } : undefined}
              className={cn(
                "size-3 shrink-0 rounded-full",
                !area && "border border-muted-foreground",
              )}
            />
            <span className="truncate">
              {filterName} · {PROJECT_STATUS_LABELS[status]}
            </span>
          </h2>
          <button
            type="button"
            onClick={() => choose(null)}
            className="flex min-h-11 shrink-0 items-center px-1 text-[13px] font-semibold text-primary"
          >
            Show all
          </button>
        </div>
      ) : null}
      {shown.length === 0 ? (
        <EmptyState>{emptyText(status, filterName)}</EmptyState>
      ) : (
        <SortableList
          // A move made under another filter or tab only saves; it never takes over this list.
          key={`${status}:${filter ?? "all"}`}
          label={
            filterName
              ? `${filterName} · ${PROJECT_STATUS_LABELS[status]}`
              : `${PROJECT_STATUS_LABELS[status]} projects`
          }
          items={shown.map((card) => ({
            id: card.id,
            title: card.name,
            node: card.node,
          }))}
          save={reorderProjects}
          listClassName="flex flex-col gap-2.5"
          rowClassName="rounded-[18px]"
          draggingClassName="shadow-lg"
        />
      )}
      <Link
        href={
          area ? `/life/projects/new?area=${area.id}` : "/life/projects/new"
        }
        className="flex h-13 items-center justify-center gap-2 rounded-button border border-track px-3 text-[15px] font-semibold"
      >
        <Plus size={18} aria-hidden="true" className="shrink-0" />
        <span className="truncate">
          {area ? `New project in ${area.name}` : "New project"}
        </span>
      </Link>
    </>
  );
}

function AreaTile({
  name,
  color,
  selected,
  line,
  onClick,
}: {
  name: string;
  /** null for No area */
  color: string | null;
  selected: boolean;
  line: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      // The area's colour is data (one of eight), not a theme colour.
      style={
        color
          ? selected
            ? { backgroundColor: color }
            : { borderLeftColor: color }
          : undefined
      }
      className={cn(
        "flex h-19 w-full flex-col justify-between rounded-2xl px-3 py-2.5 text-left select-none [-webkit-touch-callout:none]",
        selected
          ? cn(
              "text-primary-foreground",
              color === null && "bg-inverse text-inverse-foreground",
            )
          : cn(
              "bg-surface",
              color ? "border-l-4" : "border border-dashed border-track",
            ),
      )}
    >
      <span
        className={cn(
          "truncate text-[15px]",
          selected ? "font-extrabold" : "font-bold",
        )}
      >
        {name}
      </span>
      <span
        className={cn(
          "text-[12px]",
          selected ? "font-semibold" : "text-muted-foreground",
        )}
      >
        {line}
      </span>
    </button>
  );
}

/**
 * "2 projects · 4 next" for one area (or No area), in the status shown. Only active
 * projects have next actions, so other tabs show just the project count.
 */
function tileLine(
  cards: BoardCard[],
  areaId: string | null,
  projects: BoardProject[],
  status: ProjectStatus,
): string {
  const count = projects.filter(
    (p) => p.status === status && p.areaId === areaId,
  ).length;
  const projectsLabel = `${count} ${count === 1 ? "project" : "projects"}`;
  if (status !== "active") return projectsLabel;
  const next = cards
    .filter((card) => card.areaId === areaId)
    .reduce((sum, card) => sum + card.next, 0);
  return `${projectsLabel} · ${next} next`;
}

function emptyText(status: ProjectStatus, area: string | null): string {
  const label = PROJECT_STATUS_LABELS[status].toLowerCase();
  if (area) return `No ${label} projects in ${area}.`;
  return status === "active"
    ? "No active projects. A project is any outcome that takes more than one step."
    : `No ${label} projects.`;
}
