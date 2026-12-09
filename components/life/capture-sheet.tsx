"use client";

import { type FormEvent, useRef, useState, useSyncExternalStore } from "react";

import { captureTask } from "@/app/(app)/life/actions";
import { PlusIcon } from "@/components/icons";
import { Sheet } from "@/components/workouts/sheet";
import { TASK_TITLE_MAX } from "@/lib/life/constants";
import { cn } from "@/lib/utils";

// One sheet for the app, opened from the bottom nav or the sidebar.
let open = false;
const listeners = new Set<() => void>();

function setOpen(next: boolean) {
  open = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function openCaptureSheet() {
  setOpen(true);
}

/** Rendered once in the app layout. */
export function CaptureSheetHost() {
  const isOpen = useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
  return (
    <Sheet open={isOpen} onClose={() => setOpen(false)} title="Capture">
      <CaptureForm />
    </Sheet>
  );
}

type Captured = { key: number; title: string; saving: boolean };

/**
 * Enter saves and keeps the sheet open for the next item. Optimistic: the input clears
 * and the item shows under "Just captured" at once; a failed save puts the text back.
 */
function CaptureForm() {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [captured, setCaptured] = useState<Captured[]>([]);
  const nextKey = useRef(1);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = title.trim();
    if (!text) return;
    const key = nextKey.current++;
    setError(null);
    setTitle("");
    setCaptured((list) => [{ key, title: text, saving: true }, ...list]);
    void captureTask(text).then(
      (result) => settle(key, text, result.ok ? null : result.error),
      () => settle(key, text, SAVE_FAILED),
    );
  }

  function settle(key: number, text: string, failure: string | null) {
    if (failure === null) {
      setCaptured((list) =>
        list.map((item) =>
          item.key === key ? { ...item, saving: false } : item,
        ),
      );
      return;
    }
    setCaptured((list) => list.filter((item) => item.key !== key));
    setTitle((current) => (current === "" ? text : current));
    setError(failure);
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] text-muted-foreground">New item</span>
          <input
            // The sheet opens to type straight away.
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={TASK_TITLE_MAX}
            enterKeyHint="done"
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby="capture-hint"
            className="h-14 rounded-button border border-border bg-background px-4 text-base"
          />
        </label>
        <button
          type="submit"
          disabled={title.trim() === ""}
          className="flex h-14 items-center justify-center gap-2 rounded-button bg-primary font-display text-xl font-bold tracking-[0.04em] text-primary-foreground uppercase disabled:opacity-60"
        >
          <PlusIcon size={20} strokeWidth={2.4} />
          Save to inbox
        </button>
        {/* Always mounted, so a new error is announced when it appears. */}
        <p
          id="capture-hint"
          aria-live="polite"
          className={cn(
            "text-[13px]",
            error ? "font-semibold text-destructive" : "text-muted-foreground",
          )}
        >
          {error ?? "Enter saves and keeps the sheet open for the next one."}
        </p>
      </form>
      {captured.length > 0 ? (
        <section
          aria-labelledby="just-captured"
          className="flex flex-col gap-2"
        >
          <h3
            id="just-captured"
            className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase"
          >
            Just captured
          </h3>
          <ul className="flex flex-col gap-1">
            {captured.map((item) => (
              <li
                key={item.key}
                className={cn(
                  "text-sm",
                  item.saving && "text-muted-foreground",
                )}
              >
                {item.title}
                {item.saving ? (
                  <span className="sr-only"> (saving)</span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

const SAVE_FAILED = "Couldn't save. Check your connection and try again.";
