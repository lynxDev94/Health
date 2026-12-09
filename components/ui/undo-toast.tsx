"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** Long enough to read and reach the button, short enough not to linger. */
export const UNDO_TOAST_MS = 5000;

type ToastState = { id: number; message: string; undo: () => void };

/**
 * A short "Undo" toast for a change that is already saved. `show` opens it (replacing
 * any open one); render `toast` anywhere in the component, it portals to the body.
 */
export function useUndoToast() {
  const [state, setState] = useState<ToastState | null>(null);

  useEffect(() => {
    if (!state) return;
    const timer = setTimeout(() => setState(null), UNDO_TOAST_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const show = useCallback((message: string, undo: () => void) => {
    setState({ id: Date.now(), message, undo });
  }, []);

  const toast = state ? (
    <UndoToast
      key={state.id}
      message={state.message}
      onUndo={() => {
        setState(null);
        state.undo();
      }}
    />
  ) : null;

  return { show, toast };
}

function UndoToast({
  message,
  onUndo,
}: {
  message: string;
  onUndo: () => void;
}) {
  return createPortal(
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-inverse py-1 pr-1 pl-4 text-sm text-inverse-foreground shadow-lg md:bottom-6"
    >
      <span className="min-w-0 flex-1 break-words">{message}</span>
      <button
        type="button"
        onClick={onUndo}
        className="inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 font-bold"
      >
        Undo
      </button>
    </div>,
    document.body,
  );
}
