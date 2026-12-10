"use client";

import { createArea } from "@/app/(app)/life/projects/actions";
import { Sheet } from "@/components/workouts/sheet";
import type { LifeArea } from "@/lib/life/queries";

import { AreaForm } from "./area-form";

/** New area (21b): name and colour, then CREATE AREA. */
export function NewAreaSheet({
  open,
  onClose,
  areas,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  areas: readonly LifeArea[];
  onCreated?: (areaId: string) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="New area">
      <AreaForm
        areas={areas}
        submitLabel="Create area"
        onSubmit={createArea}
        onSaved={(areaId) => {
          onClose();
          onCreated?.(areaId);
        }}
        hint={`Add projects to it from a project's options, or with "New project" while the area is open.`}
      />
    </Sheet>
  );
}
