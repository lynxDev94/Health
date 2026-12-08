import type { IsoDate } from "@/lib/dates/iso-date";
import { getMissedPrompt } from "@/lib/planning/today";
import { weekdayName } from "@/lib/planning/view-model";

import { MissedSessionPrompt } from "./missed-session-prompt";

/** Asks once about the most recent planned session this week that didn't happen. */
export async function MissedSession({ today }: { today: IsoDate }) {
  const missed = await getMissedPrompt(today);
  if (!missed) return null;
  return (
    <MissedSessionPrompt
      key={missed.id}
      plannedId={missed.id}
      label={missed.label}
      dayName={weekdayName(missed.date)}
      defaultMinutes={missed.minutes}
    />
  );
}
