"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { saveLimits } from "@/app/(app)/money/actions";
import { showMessageToast } from "@/components/ui/undo-toast";
import { formatEurosRounded } from "@/lib/money/amount";
import type { MoneyCategory } from "@/lib/money/categories";
import { stepLimitCents } from "@/lib/rules/money/budget";
import { cn } from "@/lib/utils";

import { ColorDot, Stepper } from "./pill";

export type LimitRow = {
  category: MoneyCategory;
  usualCents: number;
  /** the value the stepper starts at (the current limit, or the suggestion) */
  startCents: number;
  /** ticked at the start */
  on: boolean;
};

/** Set limits (23c): tick the categories to limit, adjust in €10 steps, save. */
export function LimitsForm({
  rows,
  plannedCents,
}: {
  rows: LimitRow[];
  plannedCents: number;
}) {
  const router = useRouter();
  const [values, setValues] = useState(
    () =>
      new Map(
        rows.map((row) => [
          row.category.id,
          { on: row.on, cents: row.startCents },
        ]),
      ),
  );
  const [failed, setFailed] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const total = [...values.values()].reduce(
    (sum, value) => sum + (value.on ? value.cents : 0),
    0,
  );

  function update(
    id: string,
    change: (value: { on: boolean; cents: number }) => {
      on: boolean;
      cents: number;
    },
  ) {
    setValues((current) => {
      const next = new Map(current);
      const value = next.get(id);
      if (value) next.set(id, change(value));
      return next;
    });
  }

  function save() {
    setFailed(null);
    startTransition(async () => {
      const result = await saveLimits(
        rows.map(({ category }) => {
          const value = values.get(category.id);
          return {
            categoryId: category.id,
            limitCents: value?.on ? value.cents : 0,
          };
        }),
      );
      if (!result.ok) {
        setFailed(result.error);
        return;
      }
      router.push("/money");
      showMessageToast("Limits saved");
    });
  }

  return (
    <>
      <ul className="flex flex-col">
        {rows.map(({ category, usualCents }) => {
          const value = values.get(category.id) ?? { on: false, cents: 0 };
          return (
            <li
              key={category.id}
              className="flex min-h-16 items-center gap-2 border-b border-border"
            >
              <label className="relative -ml-2.5 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/60">
                <input
                  type="checkbox"
                  checked={value.on}
                  onChange={(event) =>
                    update(category.id, (v) => ({
                      ...v,
                      on: event.target.checked,
                    }))
                  }
                  aria-label={`Limit ${category.name}`}
                  className="absolute inset-0 cursor-pointer appearance-none opacity-0"
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none flex size-6 items-center justify-center rounded-[7px]",
                    value.on
                      ? "bg-primary text-primary-foreground"
                      : "border-2 border-border-strong",
                  )}
                >
                  {value.on ? <Check size={16} strokeWidth={3} /> : null}
                </span>
              </label>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                  <ColorDot color={category.color} size={10} />
                  <span className="truncate">{category.name}</span>
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  usually {formatEurosRounded(usualCents)}
                </span>
              </span>
              {value.on ? (
                <Stepper
                  label={`${category.name} limit`}
                  value={formatEurosRounded(value.cents)}
                  onLess={() =>
                    update(category.id, (v) => ({
                      ...v,
                      cents: stepLimitCents(v.cents, -1),
                    }))
                  }
                  onMore={() =>
                    update(category.id, (v) => ({
                      ...v,
                      cents: stepLimitCents(v.cents, 1),
                    }))
                  }
                />
              ) : (
                <span className="pr-1 text-sm text-muted-foreground">
                  No limit
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-muted-foreground">Limits total</span>
        <output aria-label="Limits total" className="text-[15px] font-bold">
          {formatEurosRounded(total)} of {formatEurosRounded(plannedCents)}{" "}
          planned
        </output>
      </div>
      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          {failed}
        </p>
      ) : null}
      <button
        type="button"
        onClick={save}
        disabled={pending}
        className="h-13.5 rounded-button bg-primary font-display text-[22px] font-extrabold tracking-[0.04em] text-primary-foreground uppercase disabled:opacity-60"
      >
        Save limits
      </button>
    </>
  );
}
