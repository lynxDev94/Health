"use client";

import { type ReactNode, useEffect, useState, useTransition } from "react";

import {
  categoryUsage,
  createCategory,
  deleteCategory,
  updateCategory,
} from "@/app/(app)/money/actions";
import { Sheet } from "@/components/workouts/sheet";
import { formatEuros } from "@/lib/money/amount";
import type { MoneyCategory } from "@/lib/money/categories";
import { cn } from "@/lib/utils";

import { CategoryForm } from "./category-form";
import { ColorDot } from "./pill";

/** New category: name, colour, optional limit; `onCreated` gets the new id. */
export function NewCategorySheet({
  open,
  onClose,
  categories,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  categories: readonly MoneyCategory[];
  onCreated?: (categoryId: string) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="New category">
      <CategoryForm
        categories={categories}
        submitLabel="Create category"
        onSubmit={createCategory}
        onSaved={(categoryId) => {
          onClose();
          onCreated?.(categoryId);
        }}
      />
    </Sheet>
  );
}

/**
 * A category's options (Categories, or a long press on a chip in Add): rename, recolour,
 * set or clear the limit, delete. Deleting one with expenses asks where they go (23e).
 */
export function CategorySheet({
  category,
  categories,
  onClose,
  onDeleted,
  before,
}: {
  category: MoneyCategory | null;
  categories: readonly MoneyCategory[];
  onClose: () => void;
  onDeleted?: (categoryId: string) => void;
  /** above the form: Move up / Move down on Categories */
  before?: ReactNode;
}) {
  const [deleting, setDeleting] = useState(false);
  const open = category !== null;

  function close() {
    setDeleting(false);
    onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title={
        category
          ? deleting
            ? `Delete "${category.name}"?`
            : category.name
          : "Category"
      }
    >
      {category ? (
        deleting ? (
          <DeleteCategory
            key={`delete-${category.id}`}
            category={category}
            categories={categories}
            onCancel={() => setDeleting(false)}
            onDeleted={() => {
              close();
              onDeleted?.(category.id);
            }}
          />
        ) : (
          <div className="flex flex-col gap-4">
            {before}
            <CategoryForm
              key={category.id}
              initial={{
                name: category.name,
                color: category.color,
                limitCents: category.limitCents,
              }}
              categories={categories}
              exceptId={category.id}
              submitLabel="Save"
              onSubmit={(input) => updateCategory(category.id, input)}
              onSaved={close}
            >
              {category.isOther ? (
                <p className="text-center text-[12px] text-muted-foreground">
                  Other can&apos;t be deleted: expenses without a category go
                  here.
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => setDeleting(true)}
                  className="h-12 rounded-button font-semibold text-destructive"
                >
                  Delete category
                </button>
              )}
            </CategoryForm>
          </div>
        )
      ) : null}
    </Sheet>
  );
}

function DeleteCategory({
  category,
  categories,
  onCancel,
  onDeleted,
}: {
  category: MoneyCategory;
  categories: readonly MoneyCategory[];
  onCancel: () => void;
  onDeleted: () => void;
}) {
  const targets = categories.filter((c) => c.id !== category.id);
  const other = targets.find((c) => c.isOther) ?? targets[0];
  const [moveTo, setMoveTo] = useState(other?.id ?? "");
  const [usage, setUsage] = useState<
    { count: number; totalCents: number } | "error" | null
  >(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let live = true;
    void categoryUsage(category.id)
      .then((result) => {
        if (live) setUsage(result.ok ? result : "error");
      })
      .catch(() => {
        if (live) setUsage("error");
      });
    return () => {
      live = false;
    };
  }, [category.id]);

  function remove() {
    setFailed(null);
    startTransition(async () => {
      const result = await deleteCategory(category.id, moveTo);
      if (result.ok) onDeleted();
      else setFailed(result.error);
    });
  }

  const count = usage !== null && usage !== "error" ? usage.count : null;

  return (
    <div className="flex flex-col gap-4">
      {usage === null ? (
        <p className="text-sm text-muted-foreground">Checking its expenses…</p>
      ) : usage === "error" ? (
        <p role="alert" className="text-sm text-destructive">
          Couldn&apos;t load its expenses. Check your connection and try again.
        </p>
      ) : usage.count === 0 ? (
        <p className="text-sm text-foreground-soft">
          It has no expenses. It disappears from Home and Add.
        </p>
      ) : (
        <>
          <p className="text-sm text-foreground-soft">
            It has{" "}
            <b>
              {usage.count} {usage.count === 1 ? "expense" : "expenses"}
            </b>{" "}
            ({formatEuros(usage.totalCents)} in total). Move them to:
          </p>
          <fieldset className="flex flex-col gap-1">
            <legend className="sr-only">Move expenses to</legend>
            {targets.map((target) => (
              <label
                key={target.id}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-3 rounded-[14px] px-3 text-[15px] font-semibold has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60",
                  moveTo === target.id && "bg-muted",
                )}
              >
                <input
                  type="radio"
                  name="move-to"
                  value={target.id}
                  checked={moveTo === target.id}
                  onChange={() => setMoveTo(target.id)}
                  className="size-5 accent-primary"
                />
                <ColorDot color={target.color} size={10} />
                {target.name}
              </label>
            ))}
          </fieldset>
          <p className="text-[12px] text-muted-foreground">
            History keeps the totals, just under the new category.
          </p>
        </>
      )}
      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          {failed}
        </p>
      ) : null}
      <button
        type="button"
        onClick={remove}
        disabled={pending || count === null || !moveTo}
        className="h-14 rounded-button bg-destructive font-display text-[22px] font-extrabold tracking-[0.04em] text-destructive-foreground uppercase disabled:opacity-60"
      >
        {count ? "Move & delete" : "Delete"}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="h-12 rounded-button font-semibold text-foreground-soft"
      >
        Cancel
      </button>
    </div>
  );
}
