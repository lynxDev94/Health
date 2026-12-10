"use client";

import {
  closestCenter,
  DndContext,
  type Announcements,
  type DragEndEvent,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  restrictToParentElement,
  restrictToVerticalAxis,
} from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { type ActionResult, reorderTasks } from "@/app/(app)/life/actions";
import { showUndoToast } from "@/components/ui/undo-toast";
import { cn } from "@/lib/utils";

import { type ReorderGroup, ReorderGroupContext } from "./reorder-group";
import { suspendSwipeRows } from "./swipe-row";

export type SortableTask = { id: string; title: string; node: ReactNode };

// A long press lifts the row, so a scroll or a swipe never starts a drag.
const PRESS = { delay: 300 } as const;
const MODIFIERS = [restrictToVerticalAxis, restrictToParentElement];

/**
 * A group of task rows that can be reordered: long-press a row, drag it up or down,
 * release. The new order saves at once (life_reorder_tasks) with Undo; the task sheet
 * offers Move up / Move down for the same group.
 */
export function SortableTasks({
  label,
  items,
}: {
  /** the group's name, for Move up / Move down in the sheet */
  label: string;
  items: SortableTask[];
}) {
  const dndId = useId();
  const serverOrder = items.map((item) => item.id);
  const serverKey = serverOrder.join(",");
  // The order shown: the server's, or moves that haven't come back from the server yet.
  // While a save is in flight, a refresh from an earlier save doesn't reset it (no jump
  // back on a slow connection); once all are back, the server's order wins.
  const [state, setState] = useState({ key: serverKey, order: serverOrder });
  const [inFlight, setInFlight] = useState(0);
  const settled = inFlight === 0;
  if (settled && state.key !== serverKey)
    setState({ key: serverKey, order: serverOrder });
  const order = state.key === serverKey || !settled ? state.order : serverOrder;
  const latest = useRef(order);
  useEffect(() => {
    latest.current = order;
  });
  const [failed, setFailed] = useState<string | null>(null);

  // A drag cut short by the group unmounting must not leave every row unswipeable.
  useEffect(() => () => suspendSwipeRows(false), []);

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { ...PRESS, tolerance: 5 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { ...PRESS, tolerance: 8 },
    }),
  );

  const byId = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  function show(next: string[]) {
    latest.current = next;
    setState((current) => ({ ...current, order: next }));
  }

  /**
   * Shows `next` at once and saves it. Not inside a transition: React would hold the new
   * order until the save came back, and the dropped row would snap back meanwhile.
   */
  async function send(next: string[]): Promise<ActionResult> {
    show(next);
    setInFlight((count) => count + 1);
    try {
      return await reorderTasks(next);
    } finally {
      setInFlight((count) => count - 1);
    }
  }

  async function save(next: string[], movedId: string): Promise<ActionResult> {
    const previous = latest.current;
    const title = byId.get(movedId)?.title ?? "task";
    setFailed(null);
    const result = await send(next);
    if (!result.ok) {
      show(previous);
      setFailed(result.error);
      return result;
    }
    showUndoToast(`Moved: ${title}`, async () => {
      const undone = await send(previous);
      if (!undone.ok) show(next);
      return undone;
    });
    return result;
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    suspendSwipeRows(false);
    if (!over || active.id === over.id) return;
    const current = latest.current;
    const from = current.indexOf(String(active.id));
    const to = current.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    void save(arrayMove(current, from, to), String(active.id));
  }

  const titleOf = (id: string | number) =>
    byId.get(String(id))?.title ?? "task";
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}.`,
    onDragOver: () => undefined,
    onDragEnd: ({ active, over }) =>
      over && over.id !== active.id
        ? `Moved ${titleOf(active.id)}.`
        : `Dropped ${titleOf(active.id)}.`,
    onDragCancel: ({ active }) => `${titleOf(active.id)} stays where it was.`,
  };

  const group: ReorderGroup = {
    label,
    position: (taskId) => {
      const index = latest.current.indexOf(taskId);
      return index < 0 ? null : { index, count: latest.current.length };
    },
    move: (taskId, delta) => {
      const current = latest.current;
      const from = current.indexOf(taskId);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= current.length) return null;
      return save(arrayMove(current, from, to), taskId);
    },
  };

  return (
    <ReorderGroupContext.Provider value={group}>
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={MODIFIERS}
        onDragStart={() => suspendSwipeRows(true)}
        onDragCancel={() => suspendSwipeRows(false)}
        onDragEnd={onDragEnd}
        accessibility={{
          announcements,
          // Rows aren't keyboard drag handles: the sheet's Move up / Move down is.
          screenReaderInstructions: { draggable: "" },
        }}
      >
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col">
            {order.map((id) => {
              const item = byId.get(id);
              return item ? (
                <SortableRow key={id} id={id}>
                  {item.node}
                </SortableRow>
              ) : null;
            })}
          </ul>
        </SortableContext>
      </DndContext>
      {failed ? (
        <p role="alert" className="text-xs font-semibold text-destructive">
          {failed}
        </p>
      ) : null}
    </ReorderGroupContext.Provider>
  );
}

function SortableRow({ id, children }: { id: string; children: ReactNode }) {
  // Only the pointer listeners: the row isn't a focusable drag handle (the sheet's Move
  // up / Move down is the keyboard way), so its buttons keep their own roles.
  const { setNodeRef, listeners, transform, transition, isDragging } =
    useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      {...listeners}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
      }}
      className={cn(
        "relative border-b border-border select-none last:border-b-0 empty:hidden",
        "[-webkit-touch-callout:none]",
        isDragging &&
          "z-10 scale-[1.03] rounded-[12px] border-transparent bg-background shadow-lg",
      )}
    >
      {children}
    </li>
  );
}
