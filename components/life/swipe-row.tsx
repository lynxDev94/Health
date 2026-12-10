"use client";

import {
  type PointerEvent,
  type ReactNode,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { cn } from "@/lib/utils";

/** Width of one action behind the row. */
export const SWIPE_ACTION_WIDTH = 76;

// Only one row is open at a time: opening one closes the rest.
let openRow: string | null = null;
const listeners = new Set<() => void>();

function setOpenRow(id: string | null) {
  openRow = id;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

type Drag = {
  pointerId: number;
  startX: number;
  startY: number;
  /** the offset when the drag began */
  from: number;
  /** pending until the move is clearly sideways (swipe) or up/down (scroll) */
  mode: "pending" | "swipe" | "scroll";
};

/**
 * A list row that slides left to show actions behind it (Done, Delete). Only a sideways
 * drag moves it, so scrolling the list is untouched; a short swipe snaps back. The actions
 * are inert while the row is closed: keyboard and screen reader users have the same
 * actions on the row itself and in the task sheet.
 */
export function SwipeRow({
  actions,
  count,
  children,
}: {
  /** the buttons behind the row, SWIPE_ACTION_WIDTH each */
  actions: ReactNode;
  count: number;
  children: ReactNode;
}) {
  const id = useId();
  const isOpen = useSyncExternalStore(
    subscribe,
    () => openRow === id,
    () => false,
  );
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const drag = useRef<Drag | null>(null);
  // A drag ends with a click on whatever is under the finger; that click is swallowed.
  const swallowClick = useRef(false);
  const width = SWIPE_ACTION_WIDTH * count;
  const offset = dragOffset ?? (isOpen ? -width : 0);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    // A swipe on touch ends without a click: don't let it swallow the next tap.
    swallowClick.current = false;
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      from: isOpen ? -width : 0,
      mode: "pending",
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    if (current.mode === "pending") {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        current.mode = "scroll";
        return;
      }
      if (Math.abs(dx) < 10) return;
      current.mode = "swipe";
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (current.mode !== "swipe") return;
    setDragOffset(Math.min(0, Math.max(-width, current.from + dx)));
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    if (current.mode !== "swipe" || dragOffset === null) {
      setDragOffset(null);
      return;
    }
    swallowClick.current = true;
    const open = dragOffset < -width / 2;
    setDragOffset(null);
    setOpenRow(open ? id : openRow === id ? null : openRow);
  }

  return (
    <div className="relative overflow-hidden">
      <div
        className="absolute inset-y-0 right-0 flex"
        style={{ width }}
        inert={!isOpen}
      >
        {actions}
      </div>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={(event) => {
          if (swallowClick.current) {
            swallowClick.current = false;
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          // A tap on an open row closes it.
          if (isOpen) {
            event.preventDefault();
            event.stopPropagation();
            setOpenRow(null);
          }
        }}
        style={{ transform: `translateX(${offset}px)` }}
        className={cn(
          "relative flex touch-pan-y items-center gap-1 bg-background",
          dragOffset === null && "transition-transform duration-200",
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** Closes whichever row is open (after one of its actions ran). */
export function closeSwipeRows() {
  setOpenRow(null);
}
