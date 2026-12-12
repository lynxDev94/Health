"use client";

import { Check, Repeat } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";

import { setPlanDayState } from "@/app/(app)/plan/actions";
import { showUndoToast } from "@/components/ui/undo-toast";
import type { Occurrence } from "@/lib/rules/plan/types";
import { cn } from "@/lib/utils";

import { openPlanSheet } from "./plan-sheet-store";

/**
 * One item on one day (25a): colour bar, title with a repeat icon, when, and a done
 * circle. Tapping the row opens it in the sheet; the circle strikes it at once and offers
 * Undo (tapping a done one clears it).
 */
export function OccurrenceRow({
  occurrence,
  when,
}: {
  occurrence: Occurrence;
  /** "10:00–11:00" or "Mon 14 · 09:00" */
  when: string;
}) {
  const { item, day } = occurrence;
  const [done, setDone] = useOptimistic(occurrence.done);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function toggle() {
    const next = !done;
    setError(null);
    startTransition(async () => {
      setDone(next);
      const result = await setPlanDayState(item.id, day, "done", next).catch(
        () => ({ ok: false as const, error: "Not saved." }),
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (next)
        showUndoToast(`Done: ${item.title}`, () =>
          setPlanDayState(item.id, day, "done", false),
        );
    });
  }

  return (
    <li className="flex min-h-15 items-center gap-3 rounded-2xl bg-surface pr-1">
      <button
        type="button"
        onClick={() => openPlanSheet({ mode: "edit", item, day, done })}
        className="flex min-h-15 min-w-0 flex-1 items-center gap-3 self-stretch text-left"
      >
        <span
          aria-hidden="true"
          // The item's colour is data (one of eight), not a theme colour.
          style={{ backgroundColor: item.color }}
          className="w-1.25 self-stretch rounded-l-2xl"
        />
        <span className="flex min-w-0 flex-1 flex-col py-2.5">
          <span
            className={cn(
              "flex items-center gap-1.5 text-[15px] font-semibold",
              done && "text-muted-foreground line-through",
            )}
          >
            <span className="truncate">{item.title}</span>
            {item.repeatKind !== "none" ? (
              <Repeat
                size={13}
                strokeWidth={2.4}
                aria-label="Repeats"
                className="shrink-0 text-muted-foreground"
              />
            ) : null}
          </span>
          <span className="text-xs text-muted-foreground">{when}</span>
        </span>
      </button>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={done}
        aria-label={`Done: ${item.title}`}
        className="flex size-11 shrink-0 items-center justify-center"
      >
        <span
          className={cn(
            "flex size-5.5 items-center justify-center rounded-full border-2 transition-colors",
            done
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border-strong",
          )}
        >
          {done ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : null}
        </span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {error ?? ""}
      </span>
    </li>
  );
}
