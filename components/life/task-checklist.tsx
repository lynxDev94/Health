"use client";

import { ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import { type ReactNode, useId, useState, useTransition } from "react";

import {
  addChecklistItem,
  deleteChecklistItem,
  renameChecklistItem,
  reorderChecklist,
  setChecklistItemDone,
} from "@/app/(app)/life/checklist-actions";
import { checklistProgress, moveItem } from "@/lib/life/checklist";
import { CHECKLIST_MAX, CHECKLIST_TEXT_MAX } from "@/lib/life/constants";
import type { ChecklistItem } from "@/lib/life/queries";
import { cn } from "@/lib/utils";

type Saved = { ok: true } | { ok: false; error: string };

/**
 * The task sheet's checklist. Each change saves at once (not with the sheet's Done), so
 * "open, tick, close" keeps the tick. A failed save puts the list back as it was.
 */
export function TaskChecklist({
  taskId,
  items: initialItems,
}: {
  taskId: string;
  items: ChecklistItem[];
}) {
  const [items, setItems] = useState(initialItems);
  const [reordering, setReordering] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ids = useId();
  const progress = checklistProgress(items);
  const full = items.length >= CHECKLIST_MAX;

  /** Shows `next` now and saves it; puts back `previous` if the save fails. */
  function change(next: ChecklistItem[], save: () => Promise<Saved>) {
    const previous = items;
    setError(null);
    setItems(next);
    startTransition(async () => {
      const result = await save();
      if (!result.ok) {
        setItems(previous);
        setError(result.error);
      }
    });
  }

  function add() {
    const text = draft.trim();
    if (!text || pending) return;
    setError(null);
    startTransition(async () => {
      const result = await addChecklistItem(taskId, text);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setItems((current) => [...current, result.item]);
      setDraft("");
    });
  }

  function toggle(item: ChecklistItem) {
    change(
      items.map((each) =>
        each.id === item.id ? { ...each, done: !each.done } : each,
      ),
      () => setChecklistItemDone(item.id, !item.done),
    );
  }

  function rename(item: ChecklistItem, text: string) {
    const trimmed = text.trim();
    if (!trimmed || trimmed === item.text) return;
    change(
      items.map((each) =>
        each.id === item.id ? { ...each, text: trimmed } : each,
      ),
      () => renameChecklistItem(item.id, trimmed),
    );
  }

  function remove(item: ChecklistItem) {
    change(
      items.filter((each) => each.id !== item.id),
      () => deleteChecklistItem(item.id),
    );
  }

  function move(index: number, by: -1 | 1) {
    const next = moveItem(items, index, by);
    change(next, () =>
      reorderChecklist(
        taskId,
        next.map((item) => item.id),
      ),
    );
  }

  return (
    <section aria-labelledby={`${ids}-label`} className="flex flex-col gap-1.5">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h3
          id={`${ids}-label`}
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground uppercase"
        >
          Checklist
          {progress ? (
            <span className="ml-1.5 text-primary-text">{progress}</span>
          ) : null}
        </h3>
        {items.length > 1 ? (
          <button
            type="button"
            onClick={() => setReordering((on) => !on)}
            aria-pressed={reordering}
            className="inline-flex min-h-11 items-center px-1 text-[13px] font-semibold text-primary-text"
          >
            {reordering ? "Done reordering" : "Reorder"}
          </button>
        ) : null}
      </div>

      {items.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border rounded-[14px] bg-muted">
          {items.map((item, index) => (
            <li key={item.id} className="flex min-h-12 items-center gap-1 pr-1">
              <label className="flex size-11 shrink-0 items-center justify-center">
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() => toggle(item)}
                  aria-label={`Done: ${item.text}`}
                  className="size-5 accent-primary"
                />
              </label>
              <ItemText
                // A new key after a save or a failed one shows the saved text.
                key={`${item.id}:${item.text}`}
                item={item}
                onRename={(text) => rename(item, text)}
              />
              {reordering ? (
                <>
                  <IconButton
                    label={`Move up: ${item.text}`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ChevronUp size={18} aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={`Move down: ${item.text}`}
                    disabled={index === items.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ChevronDown size={18} aria-hidden="true" />
                  </IconButton>
                </>
              ) : (
                <IconButton
                  label={`Delete item: ${item.text}`}
                  onClick={() => remove(item)}
                >
                  <X size={18} aria-hidden="true" />
                </IconButton>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {full ? (
        <p className="text-xs text-muted-foreground">
          A checklist holds up to {CHECKLIST_MAX} items.
        </p>
      ) : (
        <div className="flex items-center gap-2">
          <label htmlFor={`${ids}-add`} className="sr-only">
            Add a checklist item
          </label>
          <input
            id={`${ids}-add`}
            value={draft}
            maxLength={CHECKLIST_TEXT_MAX}
            placeholder="Add an item"
            autoComplete="off"
            enterKeyHint="done"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              // Enter adds the item instead of saving the whole task sheet.
              if (event.key !== "Enter") return;
              event.preventDefault();
              add();
            }}
            className="min-h-11 min-w-0 flex-1 rounded-[12px] bg-muted px-3.5 text-[15px] outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/60"
          />
          <button
            type="button"
            onClick={add}
            disabled={pending || !draft.trim()}
            aria-label="Add item"
            className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-muted text-primary-text disabled:opacity-50"
          >
            <Plus size={20} aria-hidden="true" />
          </button>
        </div>
      )}

      <p
        aria-live="polite"
        className={cn(
          "text-[13px] font-semibold text-destructive",
          !error && "sr-only",
        )}
      >
        {error ?? ""}
      </p>
    </section>
  );
}

/** The item's text, editable in place; saved when it loses focus (or on Enter). */
function ItemText({
  item,
  onRename,
}: {
  item: ChecklistItem;
  onRename: (text: string) => void;
}) {
  const [text, setText] = useState(item.text);
  return (
    <input
      value={text}
      maxLength={CHECKLIST_TEXT_MAX}
      aria-label={`Checklist item: ${item.text}`}
      autoComplete="off"
      enterKeyHint="done"
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        // Emptied: back to the saved text (Delete removes an item).
        if (!text.trim()) setText(item.text);
        else onRename(text);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        event.currentTarget.blur();
      }}
      className={cn(
        "min-h-11 min-w-0 flex-1 rounded-cell bg-transparent text-[15px] outline-none focus-visible:ring-3 focus-visible:ring-ring/60",
        item.done && "text-muted-foreground line-through",
      )}
    />
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex size-11 shrink-0 items-center justify-center text-muted-foreground disabled:opacity-30"
    >
      {children}
    </button>
  );
}
