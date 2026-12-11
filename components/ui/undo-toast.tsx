"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Long enough to read and reach the button, short enough not to linger. */
export const UNDO_TOAST_MS = 5000;

/**
 * What Undo runs; a result with ok: false shows "Couldn't undo" instead of failing
 * silently, or `undoError` when the Undo knows a more useful reason.
 */
type UndoAction = () => void | Promise<{
  ok: boolean;
  undoError?: string;
} | void>;

type Toast = {
  id: number;
  message: string;
  /** null for a plain message (no Undo button) */
  undo: UndoAction | null;
  /** Where focus goes back to after Undo (the control that made the change). */
  returnFocus: HTMLElement | null;
};

// One slot for the whole app: a new toast replaces the open one, so they never stack.
let current: Toast | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function setCurrent(toast: Toast | null) {
  current = toast;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Opens the app's undo toast for a change that is already saved. */
export function showUndoToast(message: string, undo: UndoAction) {
  const active = document.activeElement;
  setCurrent({
    id: nextId++,
    message,
    undo,
    returnFocus: active instanceof HTMLElement ? active : null,
  });
}

/** A plain message in the same slot (no Undo), e.g. after an edit. */
export function showMessageToast(message: string) {
  setCurrent({ id: nextId++, message, undo: null, returnFocus: null });
}

/**
 * Rendered once in the app layout. The live region is always mounted, so screen readers
 * announce the message when it changes; the timer pauses while the toast is hovered or
 * focused, so Undo can be reached with a keyboard.
 */
export function UndoToastHost() {
  const toast = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  const [paused, setPaused] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toast || paused) return;
    const timer = setTimeout(() => {
      if (current?.id === toast.id) setCurrent(null);
    }, UNDO_TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, paused]);

  async function undo() {
    if (!toast?.undo) return;
    setCurrent(null);
    setPaused(false);
    restoreFocus(toast.returnFocus);
    const result = await toast.undo();
    if (result && !result.ok) {
      setCurrent({
        id: nextId++,
        message: result.undoError
          ? `Couldn't undo: ${result.undoError}`
          : UNDO_FAILED,
        undo: null,
        returnFocus: null,
      });
    }
  }

  return (
    <div
      ref={root}
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-20 mx-auto max-w-md md:bottom-6"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      {toast ? (
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-inverse py-1 pr-1 pl-4 text-sm text-inverse-foreground shadow-lg">
          <span className="min-w-0 flex-1 break-words">{toast.message}</span>
          {toast.undo ? (
            <button
              type="button"
              onClick={undo}
              className="inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 font-bold"
            >
              Undo
            </button>
          ) : (
            <span className="min-h-11" />
          )}
        </div>
      ) : null}
    </div>
  );
}

const UNDO_FAILED = "Couldn't undo. Check your connection and try again.";

/**
 * Back to the control that made the change, or, when it's gone (a completed task leaves
 * its list), to the page's heading, so keyboard and screen reader users keep their place.
 */
function restoreFocus(target: HTMLElement | null) {
  if (target?.isConnected) {
    target.focus();
    return;
  }
  // Next keeps the previous page mounted but hidden: take the heading on screen.
  const heading = [...document.querySelectorAll<HTMLElement>("main h1")].find(
    (element) => element.getClientRects().length > 0,
  );
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus();
}
