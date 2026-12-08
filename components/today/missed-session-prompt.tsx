"use client";

import { X } from "lucide-react";
import { type ReactNode, useState } from "react";

import {
  type TodayPlanChoice,
  dismissMissed,
  logMissed,
  moveMissedToToday,
  skipMissed,
} from "@/app/(app)/calendar/missed-actions";
import { useAction } from "@/components/calendar/use-action";
import { RpePicker } from "@/components/workouts/rpe-picker";

/**
 * What "Move to today" can do: nothing (today is already trained or taken), take a
 * rest day, or ask what happens to today's own session (move it to a free day, or
 * replace it when there is none).
 */
export type MoveChoice =
  | { kind: "none" }
  | { kind: "simple" }
  | {
      kind: "choose";
      todayName: string;
      moveTo: { id: string; label: string } | null;
    };

type Step = "answer" | "choose" | "log";

const PRIMARY =
  "min-h-11 rounded-full bg-primary px-3.5 text-left text-[13px] font-bold text-primary-foreground disabled:opacity-50";
const SECONDARY =
  "min-h-11 rounded-full border border-track px-3.5 text-left text-[13px] font-semibold disabled:opacity-50";

export function MissedSessionPrompt({
  plannedId,
  label,
  name,
  dayName,
  defaultMinutes,
  move,
}: {
  plannedId: string;
  label: string;
  /** short name for the choices, e.g. "Push A" */
  name: string;
  dayName: string;
  defaultMinutes: number | null;
  move: MoveChoice;
}) {
  const { pending, error, run } = useAction();
  const [step, setStep] = useState<Step>("answer");
  const [hidden, setHidden] = useState(false);
  // Hidden at once; it comes back with the error if the save fails.
  if (hidden && !error) return null;

  const answer = (action: () => ReturnType<typeof skipMissed>) => {
    setHidden(true);
    run(action);
  };
  const moveToToday = (todayPlan: TodayPlanChoice | null) =>
    answer(() => moveMissedToToday(plannedId, todayPlan));
  const back = (
    <button
      type="button"
      disabled={pending}
      onClick={() => setStep("answer")}
      className={SECONDARY}
    >
      Back
    </button>
  );

  return (
    <section
      aria-labelledby="missed-heading"
      className="flex flex-col gap-2.5 rounded-card border border-track bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 id="missed-heading" className="text-[15px] font-semibold">
          You missed {label} on {dayName}
        </h2>
        <button
          type="button"
          aria-label="Close, don't ask again"
          disabled={pending}
          onClick={() => answer(() => dismissMissed(plannedId))}
          className="-mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {step === "log" ? (
        <LogForm
          dayName={dayName}
          defaultMinutes={defaultMinutes}
          pending={pending}
          onSave={(durationMinutes, rpe) =>
            answer(() => logMissed({ plannedId, durationMinutes, rpe }))
          }
          back={back}
        />
      ) : step === "choose" && move.kind === "choose" ? (
        <div
          role="group"
          aria-label={`Today already has ${move.todayName}`}
          className="flex flex-col items-start gap-2"
        >
          <p className="text-sm text-muted-foreground">
            Today already has {move.todayName}.
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              moveToToday(
                move.moveTo
                  ? { kind: "move", to: move.moveTo.id }
                  : { kind: "replace" },
              )
            }
            className={PRIMARY}
          >
            {move.moveTo
              ? `Do ${name} today, move ${move.todayName} to ${move.moveTo.label}`
              : `Do ${name} today instead of ${move.todayName}`}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => answer(() => skipMissed(plannedId))}
            className={SECONDARY}
          >
            Keep today&apos;s {move.todayName}, skip {name}
          </button>
          {back}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {move.kind !== "none" ? (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                move.kind === "simple" ? moveToToday(null) : setStep("choose")
              }
              className={PRIMARY}
            >
              Move to today
            </button>
          ) : null}
          <button
            type="button"
            disabled={pending}
            onClick={() => answer(() => skipMissed(plannedId))}
            className={SECONDARY}
          >
            Skip it
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setStep("log")}
            className={SECONDARY}
          >
            I did it, log it
          </button>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function LogForm({
  dayName,
  defaultMinutes,
  pending,
  onSave,
  back,
}: {
  dayName: string;
  defaultMinutes: number | null;
  pending: boolean;
  onSave: (durationMinutes: number, rpe: number) => void;
  back: ReactNode;
}) {
  const [minutes, setMinutes] = useState(String(defaultMinutes ?? 45));
  const [rpe, setRpe] = useState<number | null>(null);
  return (
    <form
      aria-label={`Log ${dayName}'s session`}
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (rpe !== null) onSave(Number(minutes), rpe);
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Duration (minutes)
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={360}
          required
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
          className="h-12 rounded-xl border border-track bg-background px-3 text-base font-normal"
        />
      </label>
      <RpePicker value={rpe} onChange={setRpe} />
      <button
        type="submit"
        disabled={pending || rpe === null}
        className="h-13 rounded-button bg-primary text-base font-bold text-primary-foreground disabled:opacity-50"
      >
        {pending ? "Saving…" : "SAVE WORKOUT"}
      </button>
      <div>{back}</div>
    </form>
  );
}
