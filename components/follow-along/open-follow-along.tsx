"use client";

import { useState } from "react";

import { WidePage } from "@/components/layout/wide-page";
import { ManualLogForm } from "@/components/workouts/manual-log-form";
import { useDiscardSession } from "@/components/workouts/use-discard-session";

type Props = {
  sessionId: string;
  title: string;
  /** prefill: the video's length */
  minutes: number | undefined;
};

/**
 * A follow-along session opened before videos started without one (they are now
 * created on Done): log its minutes or discard it, which frees the planned day.
 */
export function OpenFollowAlong({ sessionId, title, minutes }: Props) {
  const [error, setError] = useState<string | null>(null);
  const { discard } = useDiscardSession(sessionId, setError);
  return (
    <WidePage className="gap-4">
      <h1 className="font-display text-[30px] font-extrabold tracking-[0.04em] uppercase">
        Follow-along
      </h1>
      <div>
        <h2 className="text-lg leading-snug font-bold">{title}</h2>
        <p className="text-sm text-muted-foreground">
          This workout is still open. Log how long you followed along, or
          discard it.
        </p>
      </div>
      <ManualLogForm
        sessionId={sessionId}
        initialMinutes={minutes}
        onCancel={discard}
        cancelLabel="Discard workout"
      />
      <p
        role="status"
        aria-live="polite"
        className="text-sm text-destructive empty:hidden"
      >
        {error ?? ""}
      </p>
    </WidePage>
  );
}
