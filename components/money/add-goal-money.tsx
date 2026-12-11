"use client";

import { Plus } from "lucide-react";
import { type FormEvent, useId, useState, useTransition } from "react";

import { addGoalMoney, removeGoalMoney } from "@/app/(app)/money/goals/actions";
import { Field, inputClass } from "@/components/ui/field";
import { showUndoToast } from "@/components/ui/undo-toast";
import { Sheet } from "@/components/workouts/sheet";
import { formatEuros } from "@/lib/money/amount";
import { callAction } from "@/lib/workouts/call-action";

import { ColorDot, pillClass } from "./pill";

type GoalChoice = { id: string; name: string; color: string };

/** "Add money" (24c): put money aside for a goal by hand, or take some out. */
export function AddGoalMoney({ goals }: { goals: readonly GoalChoice[] }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [direction, setDirection] = useState<"add" | "take">("add");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function openSheet() {
    setGoalId(goals.length === 1 ? (goals[0]?.id ?? null) : null);
    setDirection("add");
    setAmount("");
    setError(null);
    setOpen(true);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!goalId) {
      setError("Pick a goal.");
      return;
    }
    const goal = goals.find((item) => item.id === goalId);
    setError(null);
    startTransition(async () => {
      const result = await callAction(() =>
        addGoalMoney({ goalId, amount, direction }),
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      showUndoToast(
        `${result.amountCents > 0 ? "Added" : "Took out"} ${formatEuros(result.amountCents)} · ${goal?.name ?? "Goal"}`,
        async () => {
          const undone = await callAction(() =>
            removeGoalMoney(result.entryId),
          );
          return undone.ok ? undone : { ok: false, undoError: undone.error };
        },
      );
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={openSheet}
        disabled={goals.length === 0}
        className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-button border border-track bg-surface font-semibold disabled:opacity-50"
      >
        <Plus size={18} aria-hidden="true" />
        Add money
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Add money"
        subtitle="What you put aside (or took out). Nothing moves between accounts."
      >
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[11px] font-bold tracking-[0.1em] text-muted-foreground">
              GOAL
            </legend>
            <div className="flex flex-wrap gap-2">
              {goals.map((goal) => (
                <button
                  key={goal.id}
                  type="button"
                  aria-pressed={goalId === goal.id}
                  onClick={() => setGoalId(goal.id)}
                  className={pillClass(goalId === goal.id)}
                >
                  <ColorDot color={goal.color} />
                  {goal.name}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex gap-2">
            {(["add", "take"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={direction === value}
                onClick={() => setDirection(value)}
                className={pillClass(direction === value)}
              >
                {value === "add" ? "Put aside" : "Take out"}
              </button>
            ))}
          </div>
          <Field label="AMOUNT (€)" htmlFor={`${id}-amount`}>
            <input
              id={`${id}-amount`}
              inputMode="decimal"
              placeholder="100"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              autoComplete="off"
              className={inputClass}
            />
          </Field>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className="h-13 rounded-button bg-primary font-display text-[20px] font-extrabold tracking-[0.04em] text-primary-foreground uppercase disabled:opacity-60"
          >
            {direction === "add" ? "Add" : "Take out"}
          </button>
        </form>
      </Sheet>
    </>
  );
}
