import type { IsoDate } from "@/lib/dates/iso-date";
import { SESSION_LABELS, type SessionType } from "@/lib/workouts/constants";

import type { Family, SwapReason } from "./types";

export type RoutineOption = {
  id: string;
  name: string;
  type: SessionType;
  families: readonly Family[];
  exerciseCount: number;
};

export type SwapOption =
  | {
      key: string;
      kind: "routine";
      routineId: string;
      type: SessionType;
      label: string;
      families: readonly Family[];
      exerciseCount: number;
    }
  | { key: string; kind: "type"; type: SessionType; label: string }
  | { key: "move"; kind: "move"; toDate: IsoDate; label: string }
  | { key: "rest"; kind: "rest"; label: string };

export const SWAP_MINUTES = [20, 35, 45, 60] as const;
export const SHORT_ON_TIME_MINUTES = 20;

const TIMER_TYPES: readonly SessionType[] = [
  "kettlebell",
  "boxing",
  "conditioning",
  "youtube",
  "mobility",
  "follow_along",
];
const LOW_ENERGY_FIRST: readonly string[] = [
  "type:mobility",
  "type:follow_along",
  "type:youtube",
  "rest",
];

/**
 * What a planned day can be swapped for: the user's routines, the timer types, moving
 * the session to the next free day this week, and rest. The reason filters and orders
 * them: no gym when the gym is busy or training at home, easy options first on low
 * energy. The swap screen no longer asks why (UI polish, 2026-12-08) and passes null;
 * reasons stay for the coach (Phase 4), which may ask instead.
 */
export function swapOptions(input: {
  routines: readonly RoutineOption[];
  reason: SwapReason | null;
  /** next rest day after the swapped day this week, if any */
  nextRestDate: IsoDate | null;
  /** the planned routine, left out of its own options */
  plannedRoutineId: string | null;
}): SwapOption[] {
  const noGym = input.reason === "gym_busy" || input.reason === "at_home";
  const options: SwapOption[] = [];

  for (const routine of input.routines) {
    if (routine.id === input.plannedRoutineId) continue;
    if (noGym && routine.type === "gym") continue;
    options.push({
      key: `routine:${routine.id}`,
      kind: "routine",
      routineId: routine.id,
      type: routine.type,
      label: routine.name,
      families: routine.families,
      exerciseCount: routine.exerciseCount,
    });
  }
  for (const type of TIMER_TYPES) {
    options.push({
      key: `type:${type}`,
      kind: "type",
      type,
      label: SESSION_LABELS[type],
    });
  }
  if (input.nextRestDate) {
    options.push({
      key: "move",
      kind: "move",
      toDate: input.nextRestDate,
      label: "Move it",
    });
  }
  options.push({ key: "rest", kind: "rest", label: "Rest" });

  if (input.reason === "low_energy") {
    const rank = (option: SwapOption) => {
      const index = LOW_ENERGY_FIRST.indexOf(option.key);
      return index === -1 ? LOW_ENERGY_FIRST.length : index;
    };
    return options
      .map((option, index) => ({ option, index }))
      .sort((a, b) => rank(a.option) - rank(b.option) || a.index - b.index)
      .map(({ option }) => option);
  }
  return options;
}

/** Default minutes for the "time I have" picker. */
export function defaultSwapMinutes(
  reason: SwapReason | null,
  plannedMinutes: number | null,
): number {
  if (reason === "short_on_time") return SHORT_ON_TIME_MINUTES;
  const closest = [...SWAP_MINUTES].sort(
    (a, b) =>
      Math.abs(a - (plannedMinutes ?? 45)) -
      Math.abs(b - (plannedMinutes ?? 45)),
  );
  return closest[0]!;
}
