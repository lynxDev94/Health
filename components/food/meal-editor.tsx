"use client";

import { CircleAlert, Info, Plus } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { useAction } from "@/components/calendar/use-action";
import { Column, Columns } from "@/components/layout/columns";
import { Chip } from "@/components/ui/chip";
import { inputClass } from "@/components/ui/field";
import {
  type DraftItem,
  ITEM_NAME_MAX,
  linkedScanId,
  type LoggableSource,
  MAX_ITEMS,
  MEAL_TYPE_SHORT,
  MEAL_TYPES,
  type MealType,
  SAVED_NAME_MAX,
} from "@/lib/food/constants";
import { formatNumber } from "@/lib/format-number";
import { cn } from "@/lib/utils";
import { scalePer100 } from "@/lib/rules/nutrition/portion";
import type { Macros } from "@/lib/rules/nutrition/types";
import { logMeal } from "@/app/(app)/food/actions";

import { GramsStepper } from "./grams-stepper";
import { type FormItem, ItemForm } from "./item-form";
import { useEstimate } from "./use-estimate";

type EditorItem = FormItem & { editing: boolean; renaming?: boolean };

type MealEditorProps = {
  date: string;
  mealType: MealType;
  source: LoggableSource;
  items: DraftItem[];
  /** items start in edit mode (manual entry, unknown barcode) */
  startEditing: boolean;
  note: string | null;
  kcalLeft: number | null;
  proteinLeft: number | null;
  savedName: string | null;
  /** the AI scan the items came from; stored with the meal */
  foodScanId?: string | null;
  /** AI scan results: each item offers "Rename" with a fresh estimate at the same grams */
  allowRename?: boolean;
  /** every change to the items or the meal (the scan keeps a draft for "Resume") */
  onChange?: (items: FormItem[], mealType: MealType) => void;
  /** Save to log was tapped (the scan drops its draft; a failed save brings it back) */
  onSubmit?: () => void;
};

let nextKey = 0;
const newKey = () => `new-${(nextKey += 1)}`;
const EMPTY: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

export function MealEditor(props: MealEditorProps) {
  const [items, setItems] = useState<EditorItem[]>(() =>
    props.items.map((item) => ({ ...item, editing: props.startEditing })),
  );
  const [mealType, setMealType] = useState<MealType>(props.mealType);
  // Its own radio group: a copy of this screen kept hidden for Back must not share it.
  const mealGroup = `mealType${useId()}`;
  const [save, setSave] = useState(false);
  const [saveName, setSaveName] = useState(props.savedName ?? "");
  const { pending, error, run } = useAction();

  // Reported after each change, and again after a failed save (onSubmit dropped it).
  // Not while saving or after a save went through (the page is leaving).
  const [submitted, setSubmitted] = useState(false);
  const { onChange } = props;
  useEffect(() => {
    if (submitted && !error) return;
    onChange?.(
      items.map((item): FormItem => ({
        key: item.key,
        name: item.name,
        grams: item.grams,
        per100: item.per100,
        barcode: item.barcode,
        confidence: item.confidence,
        scanId: item.scanId,
      })),
      mealType,
    );
  }, [items, mealType, error, submitted, onChange]);

  const totals = items.reduce<Macros>((sum, item) => {
    const t = scalePer100(item.per100, item.grams);
    return {
      kcal: sum.kcal + t.kcal,
      protein: sum.protein + t.protein,
      carbs: sum.carbs + t.carbs,
      fat: sum.fat + t.fat,
    };
  }, EMPTY);
  const editing = items.some((item) => item.editing || item.renaming);
  const canSave =
    items.length > 0 && !editing && (!save || saveName.trim() !== "");
  const foodScanId = linkedScanId(
    props.source,
    props.foodScanId,
    items.map((item) => item.scanId),
  );

  const update = (key: string, change: Partial<EditorItem>) =>
    setItems((list) =>
      list.map((item) => (item.key === key ? { ...item, ...change } : item)),
    );
  const remove = (key: string) =>
    setItems((list) => list.filter((item) => item.key !== key));

  const submit = () => {
    setSubmitted(true);
    props.onSubmit?.();
    run(() =>
      logMeal({
        date: props.date,
        mealType,
        source: props.source,
        items: items.map(({ name, grams, per100, barcode }) => ({
          name,
          grams,
          per100,
          barcode,
        })),
        saveAs: save ? saveName : null,
        foodScanId,
      }),
    );
  };

  // lg up: totals and items on the left, meal type and Save on the right.
  return (
    <div className="flex flex-col gap-3.5">
      <Columns className="lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Column className="lg:gap-3.5">
          <MealTotals totals={totals} />

          {props.note ? (
            <p className="flex items-start gap-2.5 rounded-xl bg-surface px-3 py-2.5 text-[13px] leading-snug text-foreground-soft">
              <Info
                size={18}
                aria-hidden="true"
                className="mt-px shrink-0 text-muted-foreground"
              />
              {props.note}
            </p>
          ) : null}

          {items.length > 0 ? (
            <ul className="rounded-[18px] bg-surface px-3.5 py-0.5">
              {items.map((item) =>
                item.renaming ? (
                  <RenameRow
                    key={item.key}
                    item={item}
                    onDone={(change) =>
                      update(item.key, { ...change, renaming: false })
                    }
                    onCancel={() => update(item.key, { renaming: false })}
                  />
                ) : item.editing ? (
                  <ItemForm
                    key={item.key}
                    item={item}
                    onDone={(change) =>
                      // Checked by the user: the "rough guess" tag goes.
                      update(item.key, {
                        ...change,
                        editing: false,
                        confidence: undefined,
                      })
                    }
                    onRemove={() => remove(item.key)}
                  />
                ) : (
                  <ItemRow
                    key={item.key}
                    item={item}
                    onGrams={(grams) => update(item.key, { grams })}
                    onEdit={() => update(item.key, { editing: true })}
                    onRename={
                      props.allowRename
                        ? () => update(item.key, { renaming: true })
                        : undefined
                    }
                    onRemove={() => remove(item.key)}
                  />
                ),
              )}
            </ul>
          ) : null}

          {items.length < MAX_ITEMS ? (
            <button
              type="button"
              onClick={() =>
                setItems((list) => [
                  ...list,
                  {
                    key: newKey(),
                    name: "",
                    grams: 100,
                    per100: EMPTY,
                    barcode: null,
                    editing: true,
                  },
                ])
              }
              className="flex h-12 items-center justify-center gap-2 rounded-[14px] border border-dashed border-border-strong text-sm font-semibold"
            >
              <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
              {items.length ? "Add missing item" : "Add an item"}
            </button>
          ) : null}
        </Column>
        <Column className="lg:sticky lg:top-8 lg:gap-3.5">
          <fieldset>
            <legend className="sr-only">Meal</legend>
            <div className="grid grid-cols-4 gap-1">
              {MEAL_TYPES.map((value) => (
                <Chip
                  key={value}
                  type="radio"
                  name={mealGroup}
                  value={value}
                  checked={mealType === value}
                  onChange={() => setMealType(value)}
                  className="h-11 px-0 text-xs"
                >
                  {MEAL_TYPE_SHORT[value]}
                </Chip>
              ))}
            </div>
          </fieldset>

          <label className="flex min-h-11 items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={save}
              onChange={(event) => setSave(event.target.checked)}
              className="size-5 accent-primary"
            />
            Save as a meal for one-tap logging
          </label>
          {save ? (
            <input
              aria-label="Saved meal name"
              placeholder="Name, e.g. Usual breakfast"
              maxLength={SAVED_NAME_MAX}
              value={saveName}
              onChange={(event) => setSaveName(event.target.value)}
              className={inputClass}
            />
          ) : null}

          <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] -mx-5 flex flex-col gap-2.5 border-t border-border bg-surface px-5 pt-3.5 pb-3 md:bottom-0 md:mx-0 md:rounded-t-[18px] lg:static lg:rounded-[18px] lg:border-t-0 lg:p-4">
            {props.kcalLeft !== null && props.proteinLeft !== null ? (
              <p className="flex justify-between text-[13px] text-muted-foreground">
                <span>
                  After this:{" "}
                  <b className="font-semibold text-foreground">
                    {formatNumber(
                      Math.abs(Math.round(props.kcalLeft - totals.kcal)),
                    )}{" "}
                    kcal
                  </b>{" "}
                  {props.kcalLeft - totals.kcal < 0 ? "over" : "left"}
                </span>
                <span>
                  <b className="font-semibold text-primary-text">
                    {Math.max(
                      0,
                      Math.round(props.proteinLeft - totals.protein),
                    )}{" "}
                    g
                  </b>{" "}
                  protein to go
                </span>
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : editing ? (
              <p className="text-xs text-muted-foreground">
                Tap Done on the item first.
              </p>
            ) : null}
            <button
              type="button"
              disabled={!canSave || pending}
              onClick={submit}
              className="h-13.5 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground disabled:opacity-50"
            >
              {pending ? "SAVING…" : "SAVE TO LOG"}
            </button>
          </div>
        </Column>
      </Columns>
    </div>
  );
}

function MealTotals({ totals }: { totals: Macros }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="font-display text-[44px] leading-[0.9] font-extrabold">
        {formatNumber(Math.round(totals.kcal))}
        <span className="text-xl text-muted-foreground"> KCAL</span>
      </div>
      <div className="text-[15px] font-semibold text-primary-text">
        {Math.round(totals.protein)} g protein
      </div>
      <div className="text-xs text-muted-foreground">
        {Math.round(totals.carbs)} g carbs · {Math.round(totals.fat)} g fat
      </div>
    </div>
  );
}

function ItemRow({
  item,
  onGrams,
  onEdit,
  onRename,
  onRemove,
}: {
  item: EditorItem;
  onGrams: (grams: number) => void;
  onEdit: () => void;
  onRename?: () => void;
  onRemove: () => void;
}) {
  const totals = scalePer100(item.per100, item.grams);
  return (
    // Phones: name and numbers on top, the stepper on its own row; md up: side by side.
    <li className="flex flex-col gap-1 border-b border-border py-2 last:border-b-0 md:flex-row md:items-center md:gap-2.5">
      <div className="min-w-0 md:flex-1">
        <ItemName name={item.name} />
        {item.confidence === "low" ? (
          <div className="flex items-center gap-1 text-xs font-semibold text-primary-text">
            <CircleAlert size={14} aria-hidden="true" />
            Check this: rough guess
          </div>
        ) : null}
        <div className="text-xs text-muted-foreground">
          {formatNumber(Math.round(totals.kcal))} kcal ·{" "}
          {Math.round(totals.protein)} g protein
        </div>
      </div>
      <div className="flex items-center gap-1 md:contents">
        <GramsStepper name={item.name} grams={item.grams} onChange={onGrams} />
        <div className="ml-auto flex md:ml-0">
          {onRename ? (
            <button
              type="button"
              onClick={onRename}
              aria-label={`Rename: ${item.name}`}
              className="min-h-11 px-2 text-xs font-semibold text-primary-text"
            >
              Rename
            </button>
          ) : null}
          <button
            type="button"
            onClick={onEdit}
            className="min-h-11 px-2 text-xs font-semibold text-primary-text"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="min-h-11 px-2 text-xs font-semibold text-muted-foreground"
          >
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}

/**
 * "Rename" on a scanned item (the AI got the food wrong): a new name and a fresh text
 * estimate at the same grams, e.g. pork schnitzel → chicken schnitzel. Counts as a scan.
 * "Just rename" keeps the numbers.
 */
function RenameRow({
  item,
  onDone,
  onCancel,
}: {
  item: EditorItem;
  onDone: (change: Partial<EditorItem>) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(item.name);
  const estimate = useEstimate();
  const trimmed = name.trim();

  const reEstimate = async () => {
    if (!trimmed) return;
    const result = await estimate.run(trimmed, item.grams);
    if (!result) return;
    onDone({
      name: trimmed,
      per100: result.per100,
      confidence: result.confidence,
      scanId: result.scanId,
    });
  };

  return (
    <li className="border-b border-border py-3 last:border-b-0">
      <fieldset
        disabled={estimate.pending}
        className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
      >
        <label
          htmlFor={`${id}-name`}
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
        >
          RENAME ({formatNumber(item.grams)} G)
        </label>
        <input
          id={`${id}-name`}
          value={name}
          maxLength={ITEM_NAME_MAX}
          autoComplete="off"
          autoFocus
          onChange={(event) => {
            estimate.clearError();
            setName(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void reEstimate();
          }}
          className={inputClass}
        />
        <p aria-live="polite" className="min-h-4 text-xs">
          {estimate.pending ? (
            <span className="text-foreground-soft">Estimating…</span>
          ) : estimate.error ? (
            <span className="text-destructive">{estimate.error}</span>
          ) : null}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void reEstimate()}
            disabled={!trimmed}
            className="h-11 flex-1 rounded-xl bg-inverse text-sm font-bold text-inverse-foreground disabled:opacity-60"
          >
            Rename &amp; re-estimate
          </button>
          <button
            type="button"
            onClick={() => trimmed && onDone({ name: trimmed })}
            disabled={!trimmed}
            className="h-11 rounded-xl border border-track px-3 text-sm font-semibold disabled:opacity-60"
          >
            Just rename
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="h-11 px-2 text-sm text-muted-foreground"
          >
            Cancel
          </button>
        </div>
      </fieldset>
    </li>
  );
}

/** Up to two lines; a tap shows the whole name. */
function ItemName({ name }: { name: string }) {
  const [full, setFull] = useState(false);
  return (
    <button
      type="button"
      aria-expanded={full}
      onClick={() => setFull((value) => !value)}
      className="block min-h-11 w-full py-1 text-left text-[15px] leading-snug font-semibold"
    >
      <span
        data-item-name
        className={cn("block break-words", !full && "line-clamp-2")}
      >
        {name}
      </span>
    </button>
  );
}
