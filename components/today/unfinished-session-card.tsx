import { UnfinishedSessionActions } from "@/components/today/unfinished-session-actions";
import { SESSION_LABELS, type SessionType } from "@/lib/workouts/constants";

const BUTTON =
  "flex h-13 flex-1 items-center justify-center rounded-button bg-primary-foreground text-base font-semibold text-primary";

/**
 * A timer session left open over 12 hours, on Today and Train: "You started
 * Shadowboxing yesterday, not finished." with Log it or Discard.
 */
export function UnfinishedSessionCard({
  label,
  sessionId,
  type,
  startedText,
  prefillMinutes,
  after,
}: {
  /** the region's accessible name */
  label: string;
  sessionId: string;
  type: SessionType;
  /** "yesterday" / "on Mon 7 Dec" */
  startedText: string;
  prefillMinutes: number;
  /** where Discard lands */
  after: "today" | "train";
}) {
  const title = SESSION_LABELS[type];
  return (
    <section
      aria-label={label}
      className="flex flex-col gap-2.5 rounded-card bg-primary p-4 text-primary-foreground"
    >
      <span className="text-xs font-bold tracking-[0.1em] uppercase">
        Not finished
      </span>
      <h2 className="line-clamp-1 font-display text-5xl leading-[0.9] font-extrabold uppercase">
        {title}
      </h2>
      <p className="line-clamp-2 text-sm font-medium">
        You started {title} {startedText}, not finished.
      </p>
      <UnfinishedSessionActions
        sessionId={sessionId}
        title={title}
        prefillMinutes={prefillMinutes}
        buttonClass={BUTTON}
        after={after}
      />
    </section>
  );
}
