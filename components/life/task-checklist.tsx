"use client";

import { ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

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

/** An item on screen; `saving` until a new one has its id from the server. */
type Item = ChecklistItem & { saving?: true };

type Update = (items: Item[]) => Item[];

let tempIds = 0;

/**
 * The task sheet's checklist. Each change shows at once and saves at once (not with the
 * sheet's Done), so "open, tick, close" keeps the tick. A failed save undoes only that
 * change. `onSave` gets every save, so the page can refresh once they're all in.
 */
export function TaskChecklist({
  taskId,
  items: initialItems,
  onSave,
}: {
  taskId: string;
  items: ChecklistItem[];
  onSave: (save: Promise<unknown>) => void;
}) {
  const [items, setItems] = useState<Item[]>(initialItems);
  const [reordering, setReordering] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const ids = useId();
  const progress = checklistProgress(items);
  const full = items.length >= CHECKLIST_MAX;
  const adding = items.some((item) => item.saving);

  /** Applies `apply` now and saves; runs `revert` on the latest list if the save fails. */
  function change(apply: Update, revert: Update, save: () => Promise<Saved>) {
    setError(null);
    setItems(apply);
    const saving = save().then((result) => {
      if (result.ok) return;
      setItems(revert);
      setError(result.error);
    });
    onSave(saving);
  }

  function add() {
    const text = draft.trim();
    if (!text || full) return;
    const tempId = `saving-${++tempIds}`;
    setError(null);
    setDraft("");
    setItems((current) => [
      ...current,
      { id: tempId, text, done: false, saving: true },
    ]);
    const saving = addChecklistItem(taskId, text).then((result) => {
      if (result.ok) {
        setItems((current) =>
          current.map((item) => (item.id === tempId ? result.item : item)),
        );
        return;
      }
      setItems((current) => current.filter((item) => item.id !== tempId));
      setDraft((current) => current || text);
      setError(result.error);
    });
    onSave(saving);
  }

  function setField(id: string, values: Partial<ChecklistItem>): Update {
    return (current) =>
      current.map((each) => (each.id === id ? { ...each, ...values } : each));
  }

  function toggle(item: Item) {
    change(
      setField(item.id, { done: !item.done }),
      setField(item.id, { done: item.done }),
      () => setChecklistItemDone(item.id, !item.done),
    );
  }

  function rename(item: Item, text: string) {
    const trimmed = text.trim();
    if (!trimmed || trimmed === item.text) return;
    change(
      setField(item.id, { text: trimmed }),
      setField(item.id, { text: item.text }),
      () => renameChecklistItem(item.id, trimmed),
    );
  }

  function remove(item: Item) {
    const index = items.findIndex((each) => each.id === item.id);
    change(
      (current) => current.filter((each) => each.id !== item.id),
      (current) =>
        current.some((each) => each.id === item.id)
          ? current
          : current.toSpliced(index, 0, item),
      () => deleteChecklistItem(item.id),
    );
  }

  function move(index: number, by: -1 | 1) {
    const order = items.map((item) => item.id);
    const next = moveItem(order, index, by);
    const sortBy =
      (orderIds: string[]): Update =>
      (current) =>
        current.toSorted(
          (a, b) => orderIds.indexOf(a.id) - orderIds.indexOf(b.id),
        );
    change(sortBy(next), sortBy(order), () => reorderChecklist(taskId, next));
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
        {items.length > 1 && !adding ? (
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
                  disabled={item.saving}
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
                  disabled={item.saving}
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
            disabled={!draft.trim()}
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
  item: Item;
  onRename: (text: string) => void;
}) {
  const [text, setText] = useState(item.text);
  return (
    <input
      value={text}
      maxLength={CHECKLIST_TEXT_MAX}
      aria-label={`Checklist item: ${item.text}`}
      readOnly={item.saving}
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
