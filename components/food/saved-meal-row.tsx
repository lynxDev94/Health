"use client";

import Link from "next/link";
import { useOptimistic, useState } from "react";

import { useAction } from "@/components/calendar/use-action";
import type { SavedMeal } from "@/lib/food/constants";
import { formatNumber } from "@/lib/format-number";
import { deleteSavedMeal } from "@/app/(app)/food/actions";

export function SavedMealRow({ meal }: { meal: SavedMeal }) {
  const [confirm, setConfirm] = useState(false);
  const { pending, error, run } = useAction();
  const [deleted, setDeleted] = useOptimistic(false);
  if (deleted) return null;
  return (
    <li className="flex min-h-14 flex-wrap items-center gap-2 border-b border-border py-1.5 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="line-clamp-2 text-[15px] leading-snug font-semibold break-words">
          {meal.name}
        </div>
        <div className="text-xs text-muted-foreground">
          {formatNumber(meal.kcal)} kcal · {meal.protein} g protein ·{" "}
          {meal.itemCount} {meal.itemCount === 1 ? "item" : "items"}
        </div>
      </div>
      <Link
        href={`/food/new/confirm?saved=${meal.id}`}
        className="flex h-11 items-center rounded-xl border border-track px-3 text-sm font-semibold"
      >
        Log
      </Link>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm) return setConfirm(true);
          run(
            () => deleteSavedMeal(meal.id),
            undefined,
            () => setDeleted(true),
          );
        }}
        onBlur={() => setConfirm(false)}
        className={
          confirm
            ? "h-11 rounded-xl border border-destructive px-3 text-sm font-bold text-destructive"
            : "h-11 rounded-xl px-3 text-sm font-semibold text-muted-foreground"
        }
      >
        {confirm ? "Delete?" : "Delete"}
      </button>
      {error ? (
        <p className="w-full text-xs text-destructive">{error}</p>
      ) : null}
    </li>
  );
}
