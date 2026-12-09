"use client";

import { CalendarDays, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useState } from "react";

import { useAction } from "@/components/calendar/use-action";
import { MoveDateForm } from "@/components/ui/move-date-form";
import { Sheet } from "@/components/workouts/sheet";
import type { IsoDate } from "@/lib/dates/iso-date";
import {
  type Meal,
  MEAL_TYPE_LABELS,
  type MealItem,
} from "@/lib/food/constants";
import { formatNumber } from "@/lib/format-number";
import { cn } from "@/lib/utils";
import { sumMacros } from "@/lib/rules/nutrition/day-totals";
import { scalePer100 } from "@/lib/rules/nutrition/portion";
import {
  deleteMeal,
  deleteMealItem,
  moveMeal,
  updateItemGrams,
} from "@/app/(app)/food/actions";

import { GramsStepper } from "./grams-stepper";

type Change =
  | { kind: "delete_meal" }
  | { kind: "delete_item"; id: string }
  | { kind: "grams"; id: string; grams: number };

/** The meal as it looks with a pending change applied (shown before the server answers). */
function applyChange(meal: Meal | null, change: Change): Meal | null {
  if (!meal || change.kind === "delete_meal") return null;
  const items =
    change.kind === "delete_item"
      ? meal.items.filter((item) => item.id !== change.id)
      : meal.items.map((item) =>
          item.id === change.id
            ? {
                ...item,
                grams: change.grams,
                totals: scalePer100(item.per100, change.grams),
              }
            : item,
        );
  if (items.length === 0) return null;
  return { ...meal, items, totals: sumMacros(items.map((i) => i.totals)) };
}

export function MealCard({
  meal: savedMeal,
  editable,
  date,
  dateWindow,
}: {
  meal: Meal;
  editable: boolean;
  date: IsoDate;
  /** the days the meal can move to (null when the day is no longer editable) */
  dateWindow: { min: IsoDate; max: IsoDate } | null;
}) {
  const router = useRouter();
  const [moving, setMoving] = useState(false);
  const [meal, applyOptimistic] = useOptimistic<Meal | null, Change>(
    savedMeal,
    applyChange,
  );
  const [openItem, setOpenItem] = useState<MealItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { pending, error, run } = useAction();
  if (!meal) return null;
  const title = meal.name ?? MEAL_TYPE_LABELS[meal.mealType];

  return (
    <section
      aria-label={`${MEAL_TYPE_LABELS[meal.mealType]}: ${title}`}
      className="flex flex-col gap-1 rounded-[18px] bg-surface px-3.5 py-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
            {MEAL_TYPE_LABELS[meal.mealType].toUpperCase()}
            {meal.name ? ` · ${meal.name.toUpperCase()}` : ""}
          </div>
          <div className="text-sm font-semibold">
            {formatNumber(Math.round(meal.totals.kcal))} kcal ·{" "}
            {Math.round(meal.totals.protein)} g protein
          </div>
        </div>
        {dateWindow ? (
          <button
            type="button"
            onClick={() => setMoving(true)}
            aria-label={`Change the date of ${title}`}
            className="ml-auto flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground"
          >
            <CalendarDays size={18} aria-hidden="true" />
          </button>
        ) : null}
        {editable ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!confirmDelete) return setConfirmDelete(true);
              run(
                () => deleteMeal(meal.id),
                undefined,
                () => applyOptimistic({ kind: "delete_meal" }),
              );
            }}
            onBlur={() => setConfirmDelete(false)}
            aria-label={
              confirmDelete ? `Tap again to delete ${title}` : `Delete ${title}`
            }
            className={
              confirmDelete
                ? "h-11 shrink-0 rounded-xl border border-destructive px-3 text-xs font-bold text-destructive"
                : "flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground"
            }
          >
            {confirmDelete ? (
              "Delete meal?"
            ) : (
              <Trash2 size={18} aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>
      {dateWindow ? (
        <Sheet
          open={moving}
          onClose={() => setMoving(false)}
          title={title}
          subtitle="Move this meal to another day."
        >
          <MoveDateForm
            label="Date"
            date={date}
            min={dateWindow.min}
            max={dateWindow.max}
            move={(day) => moveMeal(meal.id, day)}
            onMoved={(day) => {
              setMoving(false);
              router.push(`/food?date=${day}`);
            }}
          />
        </Sheet>
      ) : null}
      <ul>
        {meal.items.map((item) => (
          <li key={item.id} className="border-t border-border first:border-t-0">
            <button
              type="button"
              disabled={!editable || pending}
              onClick={() => setOpenItem(item)}
              className="flex min-h-11 w-full flex-col justify-center py-1.5 text-left disabled:cursor-default md:flex-row md:items-center md:justify-between md:gap-3"
            >
              {/* Two lines; the full name is in the item sheet, or shown whole when it can't open. */}
              <span
                className={cn(
                  "min-w-0 text-[15px] leading-snug break-words",
                  editable && "line-clamp-2",
                )}
              >
                {item.name}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {formatNumber(item.grams)} g ·{" "}
                {formatNumber(Math.round(item.totals.kcal))} kcal ·{" "}
                {Math.round(item.totals.protein)} g
              </span>
            </button>
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {openItem ? (
        <ItemSheet
          item={openItem}
          onClose={() => setOpenItem(null)}
          onSaveGrams={(grams) => {
            setOpenItem(null);
            run(
              () => updateItemGrams(openItem.id, grams),
              undefined,
              () => applyOptimistic({ kind: "grams", id: openItem.id, grams }),
            );
          }}
          onRemove={() => {
            setOpenItem(null);
            run(
              () => deleteMealItem(openItem.id),
              undefined,
              () => applyOptimistic({ kind: "delete_item", id: openItem.id }),
            );
          }}
        />
      ) : null}
    </section>
  );
}

function ItemSheet({
  item,
  onClose,
  onSaveGrams,
  onRemove,
}: {
  item: MealItem;
  onClose: () => void;
  onSaveGrams: (grams: number) => void;
  onRemove: () => void;
}) {
  const [grams, setGrams] = useState(item.grams);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const totals = scalePer100(item.per100, grams);

  return (
    <Sheet
      open
      onClose={onClose}
      title={item.name}
      subtitle="Change the amount or remove it."
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-display text-[32px] leading-none font-extrabold">
            {formatNumber(Math.round(totals.kcal))}
            <span className="text-base text-muted-foreground"> KCAL</span>
          </div>
          <div className="text-sm font-semibold text-primary-text">
            {Math.round(totals.protein)} g protein
          </div>
        </div>
        <GramsStepper name={item.name} grams={grams} onChange={setGrams} />
      </div>
      <button
        type="button"
        disabled={grams === item.grams}
        onClick={() => onSaveGrams(grams)}
        className="h-13 rounded-button bg-primary font-semibold text-primary-foreground disabled:opacity-50"
      >
        Save
      </button>
      <button
        type="button"
        onClick={() => {
          if (!confirmDelete) return setConfirmDelete(true);
          onRemove();
        }}
        className={
          confirmDelete
            ? "h-12 rounded-button border border-destructive font-semibold text-destructive"
            : "h-12 rounded-button border border-track font-semibold"
        }
      >
        {confirmDelete ? "Tap again to remove" : "Remove item"}
      </button>
    </Sheet>
  );
}
