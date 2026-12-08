import type {
  LightenChange,
  SwapCheck,
  SwapResult,
} from "@/lib/rules/planning/swap-verdict";
import { LOAD_HIGH, LOAD_LOW } from "@/lib/rules/planning/swap-verdict";

import { MUSCLE_GROUP_LABELS } from "./constants";
import { weekdayName } from "./view-model";

export type CheckLine = {
  key: SwapCheck["key"];
  label: string;
  detail: string;
  status: SwapCheck["status"];
};

/** Plain-language lines for the verdict's rule checks (numbers from the rules). */
export function checkLines(result: SwapResult): CheckLine[] {
  const [load, patterns, recovery] = result.checks;
  const ratio = load.target > 0 ? load.projected / load.target : 1;
  const loadWord =
    ratio < LOAD_LOW
      ? "below target"
      : ratio > LOAD_HIGH
        ? "above target"
        : "on target";
  return [
    {
      key: "load",
      label: "Training load",
      detail: `${load.projected} of ${load.target} · ${loadWord}`,
      status: load.status,
    },
    {
      key: "patterns",
      label: "Muscle groups",
      detail:
        patterns.short.length === 0
          ? "every group hits its target"
          : `short on ${patterns.short.map((f) => MUSCLE_GROUP_LABELS[f].toLowerCase()).join(", ")}`,
      status: patterns.status,
    },
    {
      key: "recovery",
      label: "Recovery",
      detail:
        recovery.issues.length === 0
          ? "no muscle group twice within 48 h"
          : recovery.issues
              .map(
                (issue) =>
                  `${MUSCLE_GROUP_LABELS[issue.family]} within 48 h of ${weekdayName(issue.date)}${issue.withDone ? " (already done)" : ""}`,
              )
              .join("; "),
      status: recovery.status,
    },
  ];
}

export function changeText(change: LightenChange): string {
  return `${weekdayName(change.date)}: train ${MUSCLE_GROUP_LABELS[change.family].toLowerCase()} lighter, at about ${change.intensityPct} %. The rest of that day stays.`;
}

/** One-line summary under the verdict title. */
export function verdictSummary(result: SwapResult): string {
  const lines = checkLines(result);
  if (result.verdict === "bad") {
    const worst = lines.find((l) => l.status === "bad");
    return worst
      ? `${worst.label}: ${worst.detail}.`
      : "This swap works against the week.";
  }
  if (result.verdict === "ok_with_change") {
    return "The week still works with one change to a later day.";
  }
  const warning = lines.find((l) => l.status === "warn");
  return warning
    ? `${warning.label}: ${warning.detail}.`
    : "The week stays on track.";
}
