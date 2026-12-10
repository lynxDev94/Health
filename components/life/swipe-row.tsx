"use client";

import {
  type PointerEvent,
  type ReactNode,
  useEffect,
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

// True while a task row is being dragged to a new place: rows don't swipe meanwhile.
let suspended = false;

/** Called by SortableTasks when a drag starts and ends. */
export function suspendSwipeRows(value: boolean) {
  suspended = value;
  if (value) setOpenRow(null);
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
  /** the live offset while swiping (state may lag a render behind) */
  offset: number | null;
  /** pending until the move is clearly sideways (swipe) or up/down (scroll) */
  mode: "pending" | "swipe" | "scroll";
};

/**
 * A list row that slides left to show actions behind it (Done, Delete). Only a sideways
 * drag moves it, so scrolling the list is untouched; a short swipe snaps back. The actions
 * render once a swipe starts and are inert while the row is closed: keyboard and screen
 * reader users have the same actions on the row itself and in the task sheet.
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
  const [revealed, setRevealed] = useState(false);
  const drag = useRef<Drag | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // A mouse drag ends with a click on whatever is under the pointer; that click is
  // swallowed. Touch sends none, so the flag also clears right after the gesture.
  const swallowClick = useRef(false);
  const width = SWIPE_ACTION_WIDTH * count;
  const offset = dragOffset ?? (isOpen ? -width : 0);

  // A tap or drag anywhere else closes the open row.
  useEffect(() => {
    if (!isOpen) return;
    function closeOutside(event: globalThis.PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpenRow(null);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [isOpen]);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      from: isOpen ? -width : 0,
      offset: null,
      mode: "pending",
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (suspended) {
      drag.current = null;
      setDragOffset(null);
      return;
    }
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    if (current.mode === "pending") {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        current.mode = "scroll";
        return;
      }
      if (Math.abs(dx) < 10) return;
      current.mode = "swipe";
      setRevealed(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (current.mode !== "swipe") return;
    current.offset = Math.min(0, Math.max(-width, current.from + dx));
    setDragOffset(current.offset);
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    setDragOffset(null);
    if (current.mode !== "swipe" || current.offset === null) return;
    swallowClick.current = true;
    setTimeout(() => {
      swallowClick.current = false;
    }, 0);
    const open = current.offset < -width / 2;
    setOpenRow(open ? id : openRow === id ? null : openRow);
  }

  return (
    <div ref={root} className="relative overflow-hidden">
      {revealed || isOpen ? (
        <div
          className="absolute inset-y-0 right-0 flex"
          style={{ width }}
          inert={!isOpen}
        >
          {actions}
        </div>
      ) : null}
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
        style={offset ? { transform: `translateX(${offset}px)` } : undefined}
        className={cn(
          "relative flex touch-pan-y items-center gap-1 bg-background",
          dragOffset === null
            ? "transition-transform duration-200"
            : "select-none",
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
