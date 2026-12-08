"use client";

import { CircleAlert, Info, Plus } from "lucide-react";
import { useId, useState } from "react";

import { useAction } from "@/components/calendar/use-action";
import { Chip } from "@/components/ui/chip";
import { inputClass } from "@/components/ui/field";
import {
  type DraftItem,
  ITEM_NAME_MAX,
  type LoggableSource,
  MAX_ITEMS,
  MEAL_TYPE_SHORT,
  MEAL_TYPES,
  type MealType,
  SAVED_NAME_MAX,
} from "@/lib/food/constants";
import { formatNumber } from "@/lib/format-number";
import { per100FromPortion, scalePer100 } from "@/lib/rules/nutrition/portion";
import type { Macros } from "@/lib/rules/nutrition/types";
import { logMeal } from "@/app/(app)/food/actions";

import { GramsStepper } from "./grams-stepper";

type EditorItem = DraftItem & { editing: boolean };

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
};

let nextKey = 0;
const newKey = () => `new-${(nextKey += 1)}`;
const EMPTY: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

export function MealEditor(props: MealEditorProps) {
  const [items, setItems] = useState<EditorItem[]>(() =>
    props.items.map((item) => ({ ...item, editing: props.startEditing })),
  );
  const [mealType, setMealType] = useState<MealType>(props.mealType);
  const [save, setSave] = useState(false);
  const [saveName, setSaveName] = useState(props.savedName ?? "");
  const { pending, error, run } = useAction();

  const totals = items.reduce<Macros>((sum, item) => {
    const t = scalePer100(item.per100, item.grams);
    return {
      kcal: sum.kcal + t.kcal,
      protein: sum.protein + t.protein,
      carbs: sum.carbs + t.carbs,
      fat: sum.fat + t.fat,
    };
  }, EMPTY);
  const editing = items.some((item) => item.editing);
  const canSave =
    items.length > 0 && !editing && (!save || saveName.trim() !== "");

  const update = (key: string, change: Partial<EditorItem>) =>
    setItems((list) =>
      list.map((item) => (item.key === key ? { ...item, ...change } : item)),
    );
  const remove = (key: string) =>
    setItems((list) => list.filter((item) => item.key !== key));

  const submit = () =>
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
        foodScanId: props.foodScanId ?? null,
      }),
    );

  return (
    <div className="flex flex-col gap-3.5">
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
            item.editing ? (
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

      <fieldset>
        <legend className="sr-only">Meal</legend>
        <div className="grid grid-cols-4 gap-1">
          {MEAL_TYPES.map((value) => (
            <Chip
              key={value}
              type="radio"
              name="mealType"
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

      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] -mx-5 flex flex-col gap-2.5 border-t border-border bg-surface px-5 pt-3.5 pb-3">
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
                {Math.max(0, Math.round(props.proteinLeft - totals.protein))} g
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
    </div>
  );
}

function ItemRow({
  item,
  onGrams,
  onEdit,
  onRemove,
}: {
  item: EditorItem;
  onGrams: (grams: number) => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const totals = scalePer100(item.per100, item.grams);
  return (
    <li className="flex min-h-16.5 items-center gap-2.5 border-b border-border py-2 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold">{item.name}</div>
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
        <div className="-ml-2 flex">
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
      <GramsStepper name={item.name} grams={item.grams} onChange={onGrams} />
    </li>
  );
}

const MACRO_FIELDS = [
  { key: "kcal", label: "KCAL", max: 900 },
  { key: "protein", label: "PROTEIN G", max: 100 },
  { key: "carbs", label: "CARBS G", max: 100 },
  { key: "fat", label: "FAT G", max: 100 },
] as const;

const parseNumber = (text: string) => {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return 0;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : null;
};

/** Name, amount and what that amount contains; stored as per-100 g values. */
function ItemForm({
  item,
  onDone,
  onRemove,
}: {
  item: EditorItem;
  onDone: (change: Pick<DraftItem, "name" | "grams" | "per100">) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const portion = scalePer100(item.per100, item.grams);
  const [name, setName] = useState(item.name);
  const [grams, setGrams] = useState(String(item.grams));
  const [values, setValues] = useState<Record<keyof Macros, string>>({
    kcal: item.per100.kcal ? String(portion.kcal) : "",
    protein: item.per100.protein ? String(portion.protein) : "",
    carbs: item.per100.carbs ? String(portion.carbs) : "",
    fat: item.per100.fat ? String(portion.fat) : "",
  });
  const [problem, setProblem] = useState<string | null>(null);

  const done = () => {
    const amount = parseNumber(grams);
    if (!name.trim()) return setProblem("Give the item a name.");
    if (amount === null || amount < 0.1 || amount > 5000)
      return setProblem("Enter the amount in grams (0.1–5000).");
    const parsed = MACRO_FIELDS.map((field) => parseNumber(values[field.key]));
    if (parsed.some((value) => value === null))
      return setProblem("Enter numbers only.");
    const [kcal = 0, protein = 0, carbs = 0, fat = 0] = parsed.map(
      (v) => v ?? 0,
    );
    const per100 = per100FromPortion({ kcal, protein, carbs, fat }, amount);
    const tooHigh = MACRO_FIELDS.find((field) => per100[field.key] > field.max);
    if (tooHigh)
      return setProblem(
        `That's more than ${tooHigh.max} ${tooHigh.key === "kcal" ? "kcal" : "g"} per 100 g. Check the amount.`,
      );
    onDone({ name: name.trim(), grams: Math.round(amount * 10) / 10, per100 });
  };

  return (
    <li className="flex flex-col gap-2.5 border-b border-border py-3 last:border-b-0">
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`${id}-name`}
          className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
        >
          ITEM
        </label>
        <input
          id={`${id}-name`}
          value={name}
          maxLength={ITEM_NAME_MAX}
          placeholder="e.g. Chicken breast"
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
          className={inputClass}
        />
      </div>
      <div className="grid grid-cols-[1fr_2fr] items-end gap-2">
        <NumberField
          id={`${id}-grams`}
          label="AMOUNT G"
          value={grams}
          onChange={setGrams}
        />
        <p className="pb-3 text-xs text-muted-foreground">
          Values below are for this amount.
        </p>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {MACRO_FIELDS.map((field) => (
          <NumberField
            key={field.key}
            id={`${id}-${field.key}`}
            label={field.label}
            value={values[field.key]}
            onChange={(value) =>
              setValues((v) => ({ ...v, [field.key]: value }))
            }
          />
        ))}
      </div>
      {problem ? (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={done}
          className="h-11 flex-1 rounded-xl bg-inverse text-sm font-bold text-inverse-foreground"
        >
          Done
        </button>
        <button
          type="button"
          onClick={onRemove}
          className="h-11 rounded-xl border border-track px-4 text-sm font-semibold"
        >
          Remove
        </button>
      </div>
    </li>
  );
}

function NumberField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label
        htmlFor={id}
        className="truncate text-[10px] font-bold tracking-[0.08em] text-muted-foreground"
      >
        {label}
      </label>
      <input
        id={id}
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} h-11 px-2.5`}
      />
    </div>
  );
}
