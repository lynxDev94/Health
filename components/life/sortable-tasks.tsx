"use client";

import { reorderTasks } from "@/app/(app)/life/actions";

import { type SortableItem, SortableList } from "./sortable-list";

export type SortableTask = SortableItem;

/** A group of task rows that can be reordered (life_reorder_tasks), with Undo. */
export function SortableTasks({
  label,
  items,
}: {
  /** the group's name, for Move up / Move down in the sheet */
  label: string;
  items: SortableTask[];
}) {
  return <SortableList label={label} items={items} save={reorderTasks} />;
}
