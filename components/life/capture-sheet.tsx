"use client";

import { CalendarDays, Tag } from "lucide-react";
import {
  type FormEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { type CaptureOptions, captureTask } from "@/app/(app)/life/actions";
import { listTags } from "@/app/(app)/life/tags/actions";
import { PlusIcon, StarIcon } from "@/components/icons";
import { Sheet } from "@/components/workouts/sheet";
import { TASK_TITLE_MAX } from "@/lib/life/constants";
import { tagLabel } from "@/lib/life/tag-label";
import { cn } from "@/lib/utils";

// One sheet for the app, opened from the bottom nav or the sidebar.
let open = false;
/** the last tag list loaded, shown while a fresh one loads */
let cachedTags: { id: string; name: string }[] = [];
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
  const ids = useId();
  const [title, setTitle] = useState("");
  const [starred, setStarred] = useState(false);
  const [tagId, setTagId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [tags, setTags] = useState(cachedTags);
  const tagsLoaded = useRef(false);

  // Tags load when the Tag picker is first touched, not with every page (the sheet lives
  // in the layout) or every open (it would queue ahead of the first capture).
  function loadTags() {
    if (tagsLoaded.current) return;
    tagsLoaded.current = true;
    void listTags().then(
      (list) => {
        cachedTags = list;
        setTags(list);
      },
      () => {
        tagsLoaded.current = false;
      },
    );
  }
  const [error, setError] = useState<string | null>(null);
  const [captured, setCaptured] = useState<Captured[]>([]);
  const nextKey = useRef(1);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = title.trim();
    if (!text) return;
    const key = nextKey.current++;
    const options: CaptureOptions = {
      starred,
      tagId: tagId || null,
      dueDate: dueDate || null,
    };
    setError(null);
    setTitle("");
    setStarred(false);
    setTagId("");
    setDueDate("");
    setCaptured((list) => [{ key, title: text, saving: true }, ...list]);
    void captureTask(text, options).then(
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
        <div className="flex flex-wrap gap-2">
          <span className="flex h-11 items-center rounded-full bg-inverse px-3.5 text-[13px] font-bold text-inverse-foreground">
            Inbox
          </span>
          <button
            type="button"
            aria-pressed={starred}
            onClick={() => setStarred((on) => !on)}
            className={cn(
              CHIP,
              starred &&
                "border-transparent bg-primary text-primary-foreground",
            )}
          >
            <StarIcon
              size={16}
              fill={starred ? "currentColor" : "none"}
              strokeWidth={2}
            />
            Focus
          </button>
          <label
            className={cn(CHIP, tagId && "border-primary text-foreground")}
          >
            <Tag size={16} aria-hidden="true" />
            <span className="sr-only">Tag</span>
            <select
              id={`${ids}-tag`}
              value={tagId}
              onChange={(event) => setTagId(event.target.value)}
              onFocus={loadTags}
              onPointerDown={loadTags}
              // 16px: iOS zooms into smaller form fields.
              className="bg-transparent text-base outline-none"
            >
              <option value="">Tag</option>
              {tags.map((tag) => (
                <option key={tag.id} value={tag.id}>
                  {tagLabel(tag.name)}
                </option>
              ))}
            </select>
          </label>
          <label
            className={cn(CHIP, dueDate && "border-primary text-foreground")}
          >
            <CalendarDays size={16} aria-hidden="true" />
            <span className="sr-only">Due date</span>
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className="w-36 bg-transparent text-base outline-none"
            />
          </label>
        </div>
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

const CHIP =
  "flex h-11 items-center gap-1.5 rounded-full border border-track px-3.5 text-[13px] font-semibold text-foreground-soft has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60";
