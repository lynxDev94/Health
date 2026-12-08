import type { LoadStatus } from "@/lib/rules/planning/load-status";

const LEVEL_LABELS = { normal: "Normal", high: "High", low: "Low" } as const;

/** "High (↑35% vs last week)", "Low (23% under your target)", "Normal". */
export function loadStatusText(status: LoadStatus): string {
  const level = LEVEL_LABELS[status.level];
  if (status.level === "normal") return level;
  const pct = Math.abs(status.changePct);
  const up = status.changePct > 0;
  if (status.basis === "last_week") {
    return `${level} (${up ? "↑" : "↓"}${pct}% vs last week)`;
  }
  return `${level} (${pct}% ${up ? "over" : "under"} your target)`;
}
