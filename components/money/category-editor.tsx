"use client";

import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";

import { reorderCategories } from "@/app/(app)/money/actions";
import { MoveButton } from "@/components/life/move-button";
import {
  type ReorderGroup,
  useReorderGroup,
} from "@/components/life/reorder-group";
import { SortableList } from "@/components/life/sortable-list";
import { formatEurosRounded } from "@/lib/money/amount";
import type { MoneyCategory } from "@/lib/money/categories";

import { ColorDot } from "./pill";

const CategorySheet = dynamic(
  () => import("./category-sheet").then((m) => m.CategorySheet),
  { ssr: false },
);
const NewCategorySheet = dynamic(
  () => import("./category-sheet").then((m) => m.NewCategorySheet),
  { ssr: false },
);

export type EditorCategory = MoneyCategory & { countThisPeriod: number };

/**
 * Categories (23d): long-press a row to drag it, tap it to rename, recolour, set a
 * limit or delete. The order is the order of the chips in Add and the tiles on Home.
 */
export function CategoryEditor({
  categories,
}: {
  categories: EditorCategory[];
}) {
  const [editing, setEditing] = useState<{
    category: EditorCategory;
    group: ReorderGroup | null;
  } | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <>
      <SortableList
        label="Categories"
        items={categories.map((category) => ({
          id: category.id,
          title: category.name,
          node: (
            <CategoryRow
              category={category}
              onOpen={(group) => setEditing({ category, group })}
            />
          ),
        }))}
        save={reorderCategories}
      />
      <p className="text-[12px] text-muted-foreground">
        Hold a category and drag to reorder; the top ones show first when adding
        an expense. Tap a category to rename, recolour, set a limit or delete
        it.
      </p>
      <button
        type="button"
        onClick={() => setCreating(true)}
        className="flex h-12 items-center justify-center gap-2 rounded-[14px] border border-dashed border-track text-[15px] font-semibold"
      >
        <Plus size={18} aria-hidden="true" />
        New category
      </button>
      <Link
        href="/money/limits"
        className="flex h-11 items-center justify-center text-sm font-semibold text-primary-text"
      >
        Suggest limits from history
      </Link>
      {creating ? (
        <NewCategorySheet
          open
          onClose={() => setCreating(false)}
          categories={categories}
        />
      ) : null}
      {editing ? (
        <CategorySheet
          category={editing.category}
          categories={categories}
          onClose={() => setEditing(null)}
          before={
            editing.group ? (
              <MoveCategory
                categoryId={editing.category.id}
                group={editing.group}
              />
            ) : null
          }
        />
      ) : null}
    </>
  );
}

function CategoryRow({
  category,
  onOpen,
}: {
  category: EditorCategory;
  onOpen: (group: ReorderGroup | null) => void;
}) {
  const group = useReorderGroup();
  const count = category.countThisPeriod;
  return (
    <button
      type="button"
      onClick={() => onOpen(group)}
      aria-label={`Edit ${category.name}`}
      className="flex min-h-15 w-full items-center gap-3 text-left"
    >
      <GripVertical
        size={18}
        aria-hidden="true"
        className="shrink-0 text-muted-foreground"
      />
      <ColorDot color={category.color} size={14} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-semibold">
          {category.name}
        </span>
        <span className="block text-xs text-muted-foreground">
          {category.limitCents === null
            ? "No limit"
            : `Limit ${formatEurosRounded(category.limitCents)}`}{" "}
          · {count} this period
        </span>
      </span>
      <Pencil
        size={18}
        aria-hidden="true"
        className="shrink-0 text-muted-foreground"
      />
    </button>
  );
}

/** Move up / Move down: the keyboard way to drag the row. */
function MoveCategory({
  categoryId,
  group,
}: {
  categoryId: string;
  group: ReorderGroup;
}) {
  const [position, setPosition] = useState(() => group.position(categoryId));
  const [failed, setFailed] = useState<string | null>(null);
  if (!position || position.count < 2) return null;

  function move(delta: -1 | 1) {
    setFailed(null);
    const saving = group.move(categoryId, delta);
    setPosition(group.position(categoryId));
    void saving?.then((result) => {
      if (result.ok) return;
      setPosition(group.position(categoryId));
      setFailed(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span
          role="status"
          className="flex-1 text-[13px] font-semibold text-muted-foreground"
        >
          {position.index + 1} of {position.count}
        </span>
        <MoveButton
          onClick={() => move(-1)}
          disabled={position.index === 0}
          icon={<ArrowUp size={18} aria-hidden="true" />}
        >
          Move up
        </MoveButton>
        <MoveButton
          onClick={() => move(1)}
          disabled={position.index === position.count - 1}
          icon={<ArrowDown size={18} aria-hidden="true" />}
        >
          Move down
        </MoveButton>
      </div>
      {failed ? (
        <p role="alert" className="text-[13px] font-semibold text-destructive">
          {failed}
        </p>
      ) : null}
    </div>
  );
}
