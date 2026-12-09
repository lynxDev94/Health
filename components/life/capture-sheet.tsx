"use client";

import {
  type FormEvent,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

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

type Captured = { key: number; title: string };

/** Enter saves and keeps the sheet open for the next item. */
function CaptureForm() {
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [captured, setCaptured] = useState<Captured[]>([]);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = title.trim();
    if (!text || pending) return;
    setError(null);
    startTransition(async () => {
      const result = await captureTask(text);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setTitle("");
      setCaptured((list) => [{ key: Date.now(), title: text }, ...list]);
    });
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
          disabled={pending || title.trim() === ""}
          className="flex h-14 items-center justify-center gap-2 rounded-button bg-primary font-display text-xl font-bold tracking-[0.04em] text-primary-foreground disabled:opacity-60"
        >
          <PlusIcon size={20} strokeWidth={2.4} />
          SAVE TO INBOX
        </button>
        <p
          id="capture-hint"
          className={cn(
            "text-[13px]",
            error ? "font-semibold text-destructive" : "text-muted-foreground",
          )}
          role={error ? "alert" : undefined}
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
            className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
          >
            JUST CAPTURED
          </h3>
          <ul className="flex flex-col gap-1">
            {captured.map((item) => (
              <li key={item.key} className="text-sm">
                {item.title}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
