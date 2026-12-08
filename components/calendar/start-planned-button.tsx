"use client";

import { useState, useTransition } from "react";

import { startPlannedSession } from "@/app/(app)/train/actions";
import { callAction } from "@/lib/workouts/call-action";
import { cn } from "@/lib/utils";

/** Starts today's planned session (the action redirects to it). */
export function StartPlannedButton({
  className,
  children = "Start",
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await callAction(startPlannedSession);
            if (!result.ok) setError(result.error);
          })
        }
        className={cn("disabled:opacity-60", className)}
      >
        {pending ? "Starting…" : children}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </>
  );
}
