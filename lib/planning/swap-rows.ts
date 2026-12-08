import type { IsoDate } from "@/lib/dates/iso-date";
import {
  SWAP_MINUTES,
  type SwapOption,
  defaultSwapMinutes,
} from "@/lib/rules/planning/swap-options";
import type { Verdict } from "@/lib/rules/planning/swap-verdict";
import { SESSION_LABELS, type SessionType } from "@/lib/workouts/constants";

import type { SwapChoice } from "./schema";

import type { CheckLine } from "./verdict-text";
import { weekdayName } from "./view-model";

/** Where a session type can be done: the swap list says it, since it no longer filters. */
export const SESSION_LOCATION: Record<
  SessionType,
  "Gym" | "Home" | "Anywhere"
> = {
  gym: "Gym",
  kettlebell: "Home",
  youtube: "Home",
  boxing: "Anywhere",
  conditioning: "Anywhere",
  mobility: "Anywhere",
  follow_along: "Anywhere",
};

// Client-safe: the swap chooser imports this at runtime. Building rows from the
// database-loaded week lives in ./swap (server-only).

/** What the swap screen shows for one option at one length (all serialisable). */
export type RowVerdict =
  | {
      ok: true;
      verdict: Verdict;
      summary: string;
      lines: CheckLine[];
      changes: { id: string; text: string }[];
      /** weekday the suggested change applies to */
      changeDay: string | null;
    }
  | { ok: false; problem: string };

export type SwapMinutes = (typeof SWAP_MINUTES)[number];

export type SwapRow = {
  key: string;
  label: string;
  subtitle: string;
  type: SessionType | null;
  choice: SwapChoice;
} & (
  | /** a session: the "time I have" length changes the verdict */ {
      timed: true;
      byMinutes: Record<SwapMinutes, RowVerdict>;
    }
  | { timed: false; verdict: RowVerdict }
);

export function verdictAt(row: SwapRow, minutes: SwapMinutes): RowVerdict {
  return row.timed ? row.byMinutes[minutes] : row.verdict;
}

/** The length closest to `minutes` (the planned length, or a value from the URL). */
export function closestSwapMinutes(minutes: number | null): SwapMinutes {
  return defaultSwapMinutes(null, minutes) as SwapMinutes;
}

export function choiceOf(option: SwapOption): SwapChoice {
  switch (option.kind) {
    case "routine":
      return { kind: "routine", routineId: option.routineId };
    case "type":
      return { kind: "type", type: option.type };
    case "move":
      return { kind: "move" };
    case "rest":
      return { kind: "rest" };
  }
}

/** "Gym · 5 exercises", "Home · Kettlebell · 3 exercises", "Anywhere · Timer session", "Rest today, train Friday". */
export function swapSubtitle(
  option: SwapOption,
  moveToDate: IsoDate | null,
): string {
  switch (option.kind) {
    case "routine":
      return [
        ...new Set([
          SESSION_LOCATION[option.type],
          SESSION_LABELS[option.type],
        ]),
        `${option.exerciseCount} exercise${option.exerciseCount === 1 ? "" : "s"}`,
      ].join(" · ");
    case "type":
      return `${SESSION_LOCATION[option.type]} · ${
        option.type === "follow_along"
          ? "Yoga, stretching or mobility video"
          : option.type === "youtube"
            ? "A YouTube class"
            : "Timer session"
      }`;
    case "move":
      return `Rest today, train ${moveToDate ? weekdayName(moveToDate) : "later"}`;
    case "rest":
      return "Take the day off";
  }
}

/** Every option with its verdict for each length, so choosing needs no round trip. */
export function swapRows(
  options: readonly SwapOption[],
  moveToDate: IsoDate | null,
  verdictFor: (choice: SwapChoice, minutes: number) => RowVerdict,
  untimedMinutes: number,
): SwapRow[] {
  return options.map((option) => {
    const choice = choiceOf(option);
    const base = {
      key: option.key,
      label: option.label,
      subtitle: swapSubtitle(option, moveToDate),
      choice,
    };
    if (option.kind === "routine" || option.kind === "type") {
      const byMinutes = Object.fromEntries(
        SWAP_MINUTES.map((m) => [m, verdictFor(choice, m)]),
      ) as Record<SwapMinutes, RowVerdict>;
      return { ...base, type: option.type, timed: true, byMinutes };
    }
    return {
      ...base,
      type: null,
      timed: false,
      verdict: verdictFor(choice, untimedMinutes),
    };
  });
}
