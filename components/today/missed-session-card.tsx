import type { IsoDate } from "@/lib/dates/iso-date";
import { type MoveOption, getMissedPrompt } from "@/lib/planning/today";
import { weekdayName } from "@/lib/planning/view-model";

import { type MoveChoice, MissedSessionPrompt } from "./missed-session-prompt";

/** Asks once about the most recent planned session this week that didn't happen. */
export async function MissedSession({ today }: { today: IsoDate }) {
  const missed = await getMissedPrompt(today);
  if (!missed) return null;
  return (
    <MissedSessionPrompt
      key={missed.id}
      plannedId={missed.id}
      label={missed.label}
      name={missed.name}
      dayName={weekdayName(missed.date)}
      defaultMinutes={missed.minutes}
      move={moveChoice(missed.move)}
    />
  );
}

function moveChoice(move: MoveOption): MoveChoice {
  if (!move) return { kind: "none" };
  if (move.kind === "simple") return { kind: "simple" };
  if (move.kind === "replace") {
    return { kind: "choose", todayName: move.todayName, moveTo: null };
  }
  const day = weekdayName(move.toDate);
  return {
    kind: "choose",
    todayName: move.todayName,
    moveTo: {
      id: move.toId,
      label: move.nextWeek ? `next week (${day})` : day,
    },
  };
}
