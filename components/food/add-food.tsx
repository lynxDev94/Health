"use client";

import { Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useOptimistic, useState } from "react";

import { useAction } from "@/components/calendar/use-action";
import { CameraIcon } from "@/components/icons";
import { Chip } from "@/components/ui/chip";
import {
  MEAL_TYPE_LABELS,
  MEAL_TYPES,
  type MealType,
  type SavedMeal,
} from "@/lib/food/constants";
import { handOffScanText } from "@/lib/food/scan/handoff";
import { formatNumber } from "@/lib/format-number";
import { logSavedMeal } from "@/app/(app)/food/actions";

import { ScanDraftBanner } from "./scan-draft-banner";

type AddFoodProps = {
  userId: string;
  date: string;
  today: string;
  yesterday: string;
  earliest: string;
  mealType: MealType;
  saved: SavedMeal[];
};

export function AddFood({
  userId,
  date,
  today,
  yesterday,
  earliest,
  mealType: initialMeal,
  saved,
}: AddFoodProps) {
  const router = useRouter();
  // Next keeps a left copy of this screen (hidden, for Back). Radios sharing a name
  // across copies form one group, so React restoring the hidden copy's choice would
  // uncheck this one: each copy gets its own group names.
  const groupId = useId();
  const [mealType, setMealType] = useState<MealType>(initialMeal);
  const [described, setDescribed] = useState("");
  const query = `date=${date}&meal=${mealType}`;
  const isEarlier = date !== today && date !== yesterday;

  const goToDate = (next: string) => {
    if (next && next !== date)
      router.replace(`/food/new?date=${next}&meal=${mealType}`, {
        scroll: false,
      });
  };

  return (
    <>
      <ScanDraftBanner userId={userId} />
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Day</legend>
        <div className="grid grid-cols-3 gap-1.5">
          <Chip
            type="radio"
            name={`day${groupId}`}
            value="today"
            checked={date === today}
            onChange={() => goToDate(today)}
          >
            Today
          </Chip>
          <Chip
            type="radio"
            name={`day${groupId}`}
            value="yesterday"
            checked={date === yesterday}
            onChange={() => goToDate(yesterday)}
          >
            Yesterday
          </Chip>
          <label
            className="relative flex h-11 items-center justify-center rounded-full border border-track text-[13px] font-semibold text-foreground-soft has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60 data-[active=true]:border-transparent data-[active=true]:bg-inverse data-[active=true]:font-bold data-[active=true]:text-inverse-foreground"
            data-active={isEarlier}
          >
            <span aria-hidden="true">
              {isEarlier ? shortDate(date) : "Earlier"}
            </span>
            <input
              type="date"
              aria-label="Log for an earlier day"
              min={earliest}
              max={today}
              value={date}
              onChange={(event) => goToDate(event.target.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend className="sr-only">Meal</legend>
        <div className="grid grid-cols-4 gap-1.5">
          {MEAL_TYPES.map((value) => (
            <Chip
              key={value}
              type="radio"
              name={`mealType${groupId}`}
              value={value}
              checked={mealType === value}
              onChange={() => setMealType(value)}
              className="px-0"
            >
              {MEAL_TYPE_LABELS[value]}
            </Chip>
          ))}
        </div>
      </fieldset>

      <Link
        href={`/food/new/scan?kind=photo&${query}`}
        className="flex h-37.5 flex-col items-start justify-between rounded-[22px] bg-primary p-5 text-left text-primary-foreground"
      >
        <span className="flex size-13 items-center justify-center rounded-2xl bg-background text-primary-text">
          <CameraIcon size={28} />
        </span>
        <span className="flex flex-col gap-0.5">
          <span className="font-display text-[34px] leading-none font-extrabold">
            SCAN YOUR MEAL
          </span>
          <span className="text-[13px] font-medium">
            Snap a photo, we estimate kcal and protein
          </span>
        </span>
      </Link>

      <form
        className="flex flex-col gap-2.5 rounded-[22px] border-2 border-primary bg-surface p-4"
        onSubmit={(event) => {
          event.preventDefault();
          const text = described.trim();
          if (!text) return;
          handOffScanText(text);
          router.push(`/food/new/scan?kind=text&${query}`);
        }}
      >
        <label
          htmlFor="describe"
          className="font-display text-[22px] leading-none font-extrabold tracking-[0.02em]"
        >
          DESCRIBE WHAT YOU ATE
        </label>
        <textarea
          id="describe"
          rows={2}
          value={described}
          maxLength={500}
          onChange={(event) => setDescribed(event.target.value)}
          placeholder="2 eggs, rye bread, coffee with milk"
          className="min-h-20 resize-none rounded-[14px] border border-track bg-background px-3.5 py-3 text-[15px]"
        />
        <button
          type="submit"
          disabled={!described.trim()}
          className="flex h-12 items-center justify-center gap-2 rounded-[14px] bg-inverse text-[15px] font-bold text-inverse-foreground disabled:opacity-50"
        >
          <Sparkles size={18} aria-hidden="true" />
          Estimate
        </button>
        <p className="text-xs text-muted-foreground">
          We estimate kcal and protein; you check before saving.
        </p>
      </form>

      <div className="grid grid-cols-2 gap-2.5">
        <Tile
          href={`/food/new/barcode?${query}`}
          label="Barcode"
          icon={<BarcodeIcon />}
        />
        <Tile
          href={`/food/new/scan?kind=label&${query}`}
          label="Label"
          icon={<LabelIcon />}
        />
      </div>

      <p className="-mt-1 text-center text-sm text-muted-foreground">
        Know the numbers?{" "}
        <Link
          href={`/food/new/confirm?source=manual&${query}`}
          className="inline-flex min-h-11 items-center font-semibold text-primary-text underline-offset-4 hover:underline"
        >
          Enter them manually
        </Link>
      </p>

      <SavedMeals saved={saved} date={date} mealType={mealType} />
    </>
  );
}

function shortDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  }).format(new Date(`${date}T00:00:00Z`));
}

function Tile({
  href,
  label,
  icon,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex h-22 flex-col items-center justify-center gap-2 rounded-[18px] border border-track bg-surface text-[13px] font-semibold text-foreground"
    >
      {icon}
      {label}
    </Link>
  );
}

function SavedMeals({
  saved,
  date,
  mealType,
}: {
  saved: SavedMeal[];
  date: string;
  mealType: MealType;
}) {
  const { pending, error, run } = useAction();
  const [added, setAdded] = useState<string | null>(null);
  // Shown at once; replaced by the error if logging fails.
  const [shownAdded, setShownAdded] = useOptimistic(added);
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <section aria-labelledby="saved-meals" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <h2
          id="saved-meals"
          className="font-display text-[22px] font-bold tracking-[0.04em]"
        >
          SAVED MEALS
        </h2>
        <Link
          href="/food/saved"
          className="flex min-h-11 items-center text-sm font-medium text-primary-text"
        >
          All
        </Link>
      </div>
      {saved.length === 0 ? (
        <p className="rounded-[18px] bg-surface px-3.5 py-4 text-sm text-muted-foreground">
          Tick &ldquo;Save as a meal&rdquo; when you log something you eat
          often, and it shows up here for one-tap logging.
        </p>
      ) : (
        <ul className="rounded-[18px] bg-surface px-3.5 py-0.5">
          {saved.map((meal) => (
            <li
              key={meal.id}
              className="flex min-h-14 items-center gap-3 border-b border-border last:border-b-0"
            >
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 text-[15px] leading-snug font-semibold break-words">
                  {meal.name}
                </div>
                <div className="text-xs text-muted-foreground">
                  {formatNumber(meal.kcal)} kcal · {meal.protein} g protein
                </div>
              </div>
              <button
                type="button"
                aria-label={`Add ${meal.name}`}
                disabled={pending && busyId === meal.id}
                onClick={() => {
                  setAdded(null);
                  setBusyId(meal.id);
                  run(
                    () => logSavedMeal(meal.id, date, mealType),
                    () => setAdded(meal.name),
                    () => setShownAdded(meal.name),
                  );
                }}
                className="flex size-11 items-center justify-center rounded-xl border border-track text-primary-text disabled:opacity-50"
              >
                <Plus
                  size={18}
                  strokeWidth={2.4}
                  aria-hidden="true"
                  className={
                    pending && busyId === meal.id ? "animate-pulse" : undefined
                  }
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p aria-live="polite" className="min-h-5 text-sm">
        {error ? (
          <span className="text-destructive">{error}</span>
        ) : shownAdded ? (
          <span className="text-foreground-soft">Added {shownAdded}.</span>
        ) : null}
      </p>
    </section>
  );
}

function BarcodeIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 5v14M8 5v14M11 5v14M15 5v14M20 5v14" />
    </svg>
  );
}

function LabelIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  );
}
