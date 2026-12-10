"use client";

import { ArrowDown, ArrowUp, ChevronRight, Menu, Plus } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState, useTransition } from "react";

import {
  deleteArea,
  reorderAreas,
  restoreArea,
  updateArea,
} from "@/app/(app)/life/projects/actions";
import { showUndoToast } from "@/components/ui/undo-toast";
import { Sheet } from "@/components/workouts/sheet";
import type { LifeArea } from "@/lib/life/queries";

import { AreaForm } from "./area-form";
import { MoveButton } from "./move-button";
import { type ReorderGroup, useReorderGroup } from "./reorder-group";
import { SortableList } from "./sortable-list";

// Loaded on first "New area": most visits never open it.
const NewAreaSheet = dynamic(
  () => import("./new-area-sheet").then((m) => m.NewAreaSheet),
  { ssr: false },
);

type EditorArea = LifeArea & { projects: number };

/**
 * Edit areas (21c): long-press a row to drag it, tap it to rename, recolour or delete.
 * Deleting keeps the projects (they show under No area); Undo puts them back.
 */
export function AreaEditor({ areas }: { areas: EditorArea[] }) {
  const [editing, setEditing] = useState<{
    area: EditorArea;
    group: ReorderGroup | null;
  } | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <>
      {areas.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">
          No areas yet. Areas group your projects: Business, Home, Health…
        </p>
      ) : (
        <SortableList
          label="Areas"
          items={areas.map((area) => ({
            id: area.id,
            title: area.name,
            node: (
              <AreaRow
                area={area}
                onOpen={(group) => setEditing({ area, group })}
              />
            ),
          }))}
          save={reorderAreas}
        />
      )}
      <p className="text-[12px] text-muted-foreground">
        Hold an area and drag to reorder. Tap an area to rename, recolour or
        delete it. Deleting an area keeps its projects; they move to “No area”.
      </p>
      <button
        type="button"
        onClick={() => setCreating(true)}
        className="flex h-12 items-center justify-center gap-2 rounded-[14px] border border-dashed border-track text-[15px] font-semibold"
      >
        <Plus size={18} aria-hidden="true" />
        New area
      </button>
      <Link
        href="/life/projects"
        className="flex h-13.5 items-center justify-center rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground uppercase"
      >
        Done
      </Link>
      {creating ? (
        <NewAreaSheet open onClose={() => setCreating(false)} areas={areas} />
      ) : null}
      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.area.name ?? "Area"}
      >
        {editing ? (
          <EditArea
            key={editing.area.id}
            area={editing.area}
            areas={areas}
            group={editing.group}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </Sheet>
    </>
  );
}

function AreaRow({
  area,
  onOpen,
}: {
  area: EditorArea;
  onOpen: (group: ReorderGroup | null) => void;
}) {
  const group = useReorderGroup();
  return (
    <button
      type="button"
      onClick={() => onOpen(group)}
      aria-label={`Edit ${area.name}`}
      className="flex min-h-14 w-full items-center gap-3 text-left"
    >
      <Menu
        size={18}
        aria-hidden="true"
        className="shrink-0 text-muted-foreground"
      />
      <span
        aria-hidden="true"
        // The area's colour is data (one of eight), not a theme colour.
        style={{ backgroundColor: area.color }}
        className="size-3.5 shrink-0 rounded-full"
      />
      <span className="min-w-0 flex-1 truncate text-base font-semibold">
        {area.name}
      </span>
      <span className="shrink-0 text-[13px] text-muted-foreground">
        {area.projects} {area.projects === 1 ? "project" : "projects"}
      </span>
      <ChevronRight
        size={16}
        aria-hidden="true"
        className="shrink-0 text-muted-foreground"
      />
    </button>
  );
}

function EditArea({
  area,
  areas,
  group,
  onDone,
}: {
  area: EditorArea;
  areas: EditorArea[];
  group: ReorderGroup | null;
  onDone: () => void;
}) {
  const [deleting, startDelete] = useTransition();
  const [failed, setFailed] = useState<string | null>(null);

  function remove() {
    setFailed(null);
    startDelete(async () => {
      const result = await deleteArea(area.id);
      if (!result.ok) {
        setFailed(result.error);
        return;
      }
      onDone();
      showUndoToast(`Deleted: ${area.name}`, () => restoreArea(area.id));
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {group ? <MoveArea areaId={area.id} group={group} /> : null}
      <AreaForm
        initial={{ name: area.name, color: area.color }}
        areas={areas}
        exceptId={area.id}
        submitLabel="Save"
        onSubmit={(input) => updateArea(area.id, input)}
        onSaved={onDone}
      >
        <button
          type="button"
          onClick={remove}
          disabled={deleting}
          className="h-12 rounded-button font-semibold text-destructive disabled:opacity-60"
        >
          Delete area
        </button>
        {area.projects > 0 ? (
          <p className="-mt-2 text-center text-[12px] text-muted-foreground">
            Its {area.projects}{" "}
            {area.projects === 1 ? "project stays" : "projects stay"}, under “No
            area”.
          </p>
        ) : null}
        {failed ? (
          <p role="alert" className="text-sm text-destructive">
            {failed}
          </p>
        ) : null}
      </AreaForm>
    </div>
  );
}

/** Move up / Move down: the keyboard way to drag the area's row. */
function MoveArea({ areaId, group }: { areaId: string; group: ReorderGroup }) {
  const [position, setPosition] = useState(() => group.position(areaId));
  const [failed, setFailed] = useState<string | null>(null);
  if (!position || position.count < 2) return null;

  function move(delta: -1 | 1) {
    setFailed(null);
    const saving = group.move(areaId, delta);
    setPosition(group.position(areaId));
    void saving?.then((result) => {
      if (result.ok) return;
      setPosition(group.position(areaId));
      setFailed(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span
          role="status"
          className="flex-1 text-[13px] font-semibold text-muted-foreground"
        >
          {position.index + 1} of {position.count}
        </span>
        <MoveButton
          onClick={() => move(-1)}
          disabled={position.index === 0}
          icon={<ArrowUp size={18} aria-hidden="true" />}
        >
          Move up
        </MoveButton>
        <MoveButton
          onClick={() => move(1)}
          disabled={position.index === position.count - 1}
          icon={<ArrowDown size={18} aria-hidden="true" />}
        >
          Move down
        </MoveButton>
      </div>
      {failed ? (
        <p role="alert" className="text-[13px] font-semibold text-destructive">
          {failed}
        </p>
      ) : null}
    </div>
  );
}
