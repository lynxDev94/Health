"use client";

import { MoreHorizontal } from "lucide-react";
import { useState } from "react";

import {
  moveSession,
  repeatSession,
  saveSessionAsRoutine,
} from "@/app/(app)/train/actions";
import { useAction } from "@/components/calendar/use-action";
import { MoveDateForm } from "@/components/ui/move-date-form";
import type { IsoDate } from "@/lib/dates/iso-date";

import { Sheet } from "./sheet";

/** A finished session's actions: repeat it, keep its exercises as a routine, or move it. */
export function SessionMenu({
  sessionId,
  label,
  canSaveRoutine,
  date,
  dateWindow,
}: {
  sessionId: string;
  label: string;
  canSaveRoutine: boolean;
  date: IsoDate;
  /** the days it can move to; null when it's too old to move */
  dateWindow: { min: IsoDate; max: IsoDate } | null;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [saved, setSaved] = useState(false);
  const { pending, error, run } = useAction();

  return (
    <>
      <button
        type="button"
        aria-label={`More for ${label}`}
        onClick={() => {
          setSaved(false);
          setOpen(true);
        }}
        className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground"
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => repeatSession(sessionId))}
          className="h-13 rounded-button bg-primary text-base font-bold text-primary-foreground disabled:opacity-50"
        >
          Repeat this session
        </button>
        {canSaveRoutine ? (
          <form
            aria-label="Save as routine"
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => saveSessionAsRoutine(sessionId, name),
                () => setSaved(true),
              );
            }}
          >
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Save as routine
              <input
                value={name}
                onChange={(e) => {
                  setSaved(false);
                  setName(e.target.value);
                }}
                required
                maxLength={60}
                placeholder="Push day"
                className="h-12 rounded-xl border border-track bg-background px-3 text-base font-normal"
              />
            </label>
            <button
              type="submit"
              disabled={pending}
              className="h-12 rounded-button border border-track text-sm font-semibold disabled:opacity-50"
            >
              {saved ? "Saved to routines" : "Save routine"}
            </button>
          </form>
        ) : null}
        {dateWindow ? (
          <MoveDateForm
            label="Change date"
            date={date}
            min={dateWindow.min}
            max={dateWindow.max}
            move={(day) => moveSession(sessionId, day)}
          />
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </Sheet>
    </>
  );
}
