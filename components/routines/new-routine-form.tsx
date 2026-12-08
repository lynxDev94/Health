"use client";

import { useState } from "react";

import { createRoutine } from "@/app/(app)/train/routines/actions";
import { useAction } from "@/components/calendar/use-action";
import {
  SESSION_LABELS,
  ROUTINE_TYPES,
  type SessionType,
} from "@/lib/workouts/constants";

export function NewRoutineForm() {
  const [name, setName] = useState("");
  const [type, setType] = useState<SessionType>("gym");
  const { pending, error, run } = useAction();
  return (
    <form
      aria-label="New routine"
      className="flex flex-col gap-2.5 rounded-[18px] bg-surface p-4 lg:max-w-2xl"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => createRoutine(name, type));
      }}
    >
      <h2 className="text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
        NEW ROUTINE
      </h2>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <label>
          <span className="sr-only">Routine name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={60}
            placeholder="Push day"
            className="h-12 w-full rounded-xl border border-track bg-background px-3 text-base"
          />
        </label>
        <label>
          <span className="sr-only">Type</span>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as SessionType)}
            className="h-12 rounded-xl border border-track bg-background px-2.5 text-base"
          >
            {ROUTINE_TYPES.map((t) => (
              <option key={t} value={t}>
                {SESSION_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="h-12 rounded-button bg-primary text-base font-bold text-primary-foreground disabled:opacity-50"
      >
        {pending ? "Creating…" : "Create routine"}
      </button>
    </form>
  );
}
