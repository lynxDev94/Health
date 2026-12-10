"use client";

import { CircleAlert, Sparkles } from "lucide-react";
import { useId, useRef, useState } from "react";

import { inputClass } from "@/components/ui/field";
import { type DraftItem, ITEM_NAME_MAX } from "@/lib/food/constants";
import type { Confidence } from "@/lib/food/scan/schema";
import {
  MAX_GRAMS,
  per100FromPortion,
  scalePer100,
} from "@/lib/rules/nutrition/portion";
import type { Macros } from "@/lib/rules/nutrition/types";

import { useEstimate, warmUpEstimate } from "./use-estimate";

/** `scanId`: the text scan an "Estimate" filled this item from. */
export type FormItem = DraftItem & { scanId?: string };
export type FormResult = Pick<FormItem, "name" | "grams" | "per100" | "scanId">;

/**
 * An item filled in by "Estimate". While its numbers are untouched (`per100` set), a new
 * amount rescales them; typing a number makes them the user's own.
 */
type Estimated = {
  scanId: string;
  confidence: Confidence | null;
  per100: Macros | null;
};

const MACRO_FIELDS = [
  { key: "kcal", label: "KCAL", max: 900 },
  { key: "protein", label: "PROTEIN G", max: 100 },
  { key: "carbs", label: "CARBS G", max: 100 },
  { key: "fat", label: "FAT G", max: 100 },
] as const;

type Values = Record<keyof Macros, string>;

const parseNumber = (text: string) => {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return 0;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : null;
};

const parseAmount = (text: string) => {
  const amount = parseNumber(text);
  return amount !== null && amount >= 0.1 && amount <= MAX_GRAMS
    ? amount
    : null;
};

/** What `grams` of a food contains, as the form shows it (a zero stays empty). */
function portionValues(per100: Macros, grams: number): Values {
  const portion = scalePer100(per100, grams);
  const show = (key: keyof Macros) => (per100[key] ? String(portion[key]) : "");
  return {
    kcal: show("kcal"),
    protein: show("protein"),
    carbs: show("carbs"),
    fat: show("fat"),
  };
}

/** Name, amount and what that amount contains; stored as per-100 g values. */
export function ItemForm({
  item,
  onDone,
  onRemove,
}: {
  item: FormItem;
  onDone: (change: FormResult) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(item.name);
  const [grams, setGrams] = useState(String(item.grams));
  const [values, setValues] = useState<Values>(() =>
    portionValues(item.per100, item.grams),
  );
  // The default 100 g isn't an amount the user gave; "Estimate" then picks a portion.
  const [amountGiven, setAmountGiven] = useState(item.grams !== 100);
  const [estimated, setEstimated] = useState<Estimated | null>(() =>
    item.scanId
      ? { scanId: item.scanId, confidence: null, per100: item.per100 }
      : null,
  );
  // Words like "5 pieces" for Estimate; the estimate turns them into grams.
  const [portion, setPortion] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const estimate = useEstimate();
  const amountInput = useRef<HTMLInputElement>(null);

  const edited = () => {
    setProblem(null);
    estimate.clearError();
  };
  const changeName = (value: string) => {
    edited();
    setName(value);
    // A renamed item keeps its estimate (usually a typo fix); only the hint goes.
    if (estimated?.confidence) setEstimated({ ...estimated, confidence: null });
    if (value.trim() && values.kcal.trim() === "") warmUpEstimate();
  };
  const changeGrams = (value: string) => {
    edited();
    setGrams(value);
    setAmountGiven(value.trim() !== "");
    const amount = parseAmount(value);
    if (estimated?.per100 && amount !== null)
      setValues(portionValues(estimated.per100, amount));
  };
  const changeValue = (key: keyof Macros, value: string) => {
    edited();
    setValues((current) => ({ ...current, [key]: value }));
    if (estimated?.per100) setEstimated({ ...estimated, per100: null });
  };

  const fillFromEstimate = async () => {
    edited();
    const words = portion.trim();
    const amount = !words && amountGiven ? parseAmount(grams) : null;
    if (!words && amountGiven && amount === null)
      return setProblem("Enter the amount in grams (0.1–5000).");
    const result = await estimate.run(name.trim(), amount, words);
    if (!result) return;
    setPortion("");
    setGrams(String(result.grams));
    setAmountGiven(true);
    setValues(portionValues(result.per100, result.grams));
    setEstimated({
      scanId: result.scanId,
      confidence: result.confidence,
      per100: result.per100,
    });
    // The fieldset was disabled while estimating, so focus went to the page.
    requestAnimationFrame(() => amountInput.current?.focus());
  };

  const done = () => {
    const amount = parseAmount(grams);
    if (!name.trim()) return setProblem("Give the item a name.");
    if (amount === null)
      return setProblem("Enter the amount in grams (0.1–5000).");
    const per100 = estimated?.per100 ?? per100FromValues(values, amount);
    if (typeof per100 === "string") return setProblem(per100);
    onDone({
      name: name.trim(),
      grams: Math.round(amount * 10) / 10,
      per100,
      scanId: estimated?.scanId,
    });
  };

  // Offered whenever there's a name: a filled-in item (a scan, an earlier estimate) can be
  // estimated again, e.g. after a rename.
  const canEstimate = name.trim() !== "";
  const hasValues =
    estimated !== null ||
    Object.values(values).some((value) => value.trim() !== "");
  const status = estimate.pending
    ? { tone: "quiet", text: "Estimating…" }
    : problem || estimate.error
      ? { tone: "error", text: problem ?? estimate.error }
      : estimated?.confidence === "low"
        ? {
            tone: "warn",
            text: "Rough guess: check the amount and numbers, then tap Done.",
          }
        : estimated?.confidence
          ? {
              tone: "quiet",
              text: "Estimated. Change the amount to your portion; the numbers follow.",
            }
          : null;

  return (
    <li className="border-b border-border py-3 last:border-b-0">
      {/* Locked while estimating, so the answer can't overwrite what is typed meanwhile. */}
      <fieldset
        disabled={estimate.pending}
        className="m-0 flex min-w-0 flex-col gap-2.5 border-0 p-0"
      >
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
            onChange={(event) => changeName(event.target.value)}
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`${id}-portion`}
            className="text-[11px] font-bold tracking-[0.1em] text-muted-foreground"
          >
            HOW MUCH? (OPTIONAL, FOR ESTIMATE)
          </label>
          <input
            id={`${id}-portion`}
            value={portion}
            maxLength={60}
            placeholder="e.g. 5 pieces, 1 bowl"
            autoComplete="off"
            onChange={(event) => {
              edited();
              setPortion(event.target.value);
            }}
            className={inputClass}
          />
        </div>
        <div className="grid grid-cols-[1fr_2fr] items-end gap-2">
          <NumberField
            id={`${id}-grams`}
            label="AMOUNT G"
            value={grams}
            onChange={changeGrams}
            inputRef={amountInput}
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
              onChange={(value) => changeValue(field.key, value)}
            />
          ))}
        </div>
        {canEstimate ? (
          <button
            type="button"
            onClick={fillFromEstimate}
            className="flex h-11 items-center justify-center gap-2 rounded-xl border border-track text-sm font-semibold text-primary-text disabled:opacity-60"
          >
            <Sparkles size={16} aria-hidden="true" />
            {hasValues
              ? "Re-estimate"
              : portion.trim() || !amountGiven
                ? "Estimate amount, kcal and protein"
                : "Estimate kcal and protein"}
          </button>
        ) : null}
        <p aria-live="polite" className="min-h-4 text-xs">
          {status ? (
            <span
              className={
                status.tone === "error"
                  ? "text-destructive"
                  : "flex items-center gap-1 text-foreground-soft"
              }
            >
              {status.tone === "warn" ? (
                <CircleAlert size={14} aria-hidden="true" />
              ) : null}
              {status.text}
            </span>
          ) : null}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={done}
            className="h-11 flex-1 rounded-xl bg-inverse text-sm font-bold text-inverse-foreground disabled:opacity-60"
          >
            Done
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="h-11 rounded-xl border border-track px-4 text-sm font-semibold disabled:opacity-60"
          >
            Remove
          </button>
        </div>
      </fieldset>
    </li>
  );
}

/** Per-100 g values from typed portion values, or what is wrong with them. */
function per100FromValues(values: Values, amount: number): Macros | string {
  const parsed = MACRO_FIELDS.map((field) => parseNumber(values[field.key]));
  if (parsed.some((value) => value === null)) return "Enter numbers only.";
  const [kcal = 0, protein = 0, carbs = 0, fat = 0] = parsed.map((v) => v ?? 0);
  const per100 = per100FromPortion({ kcal, protein, carbs, fat }, amount);
  const tooHigh = MACRO_FIELDS.find((field) => per100[field.key] > field.max);
  return tooHigh
    ? `That's more than ${tooHigh.max} ${tooHigh.key === "kcal" ? "kcal" : "g"} per 100 g. Check the amount.`
    : per100;
}

function NumberField({
  id,
  label,
  value,
  onChange,
  inputRef,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  inputRef?: React.Ref<HTMLInputElement>;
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
        ref={inputRef}
        id={id}
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} h-11 px-2.5`}
      />
    </div>
  );
}
