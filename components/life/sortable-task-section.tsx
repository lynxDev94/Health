import type { ReactNode } from "react";

import { GroupLabel } from "./life-screen";
import { type SortableTask, SortableTasks } from "./sortable-tasks";

/**
 * TaskSection for a group that can be reordered (a project section, a Next group). Kept
 * apart from life-screen so only the screens that sort load @dnd-kit.
 */
export function SortableTaskSection({
  id,
  label,
  groupLabel,
  items,
}: {
  id: string;
  label: ReactNode;
  /** the group's name, for Move up / Move down in the sheet */
  groupLabel: string;
  /** each row's id and title, and a TaskItem with `bare` */
  items: SortableTask[];
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <GroupLabel id={id}>{label}</GroupLabel>
      <SortableTasks label={groupLabel} items={items} />
    </section>
  );
}
