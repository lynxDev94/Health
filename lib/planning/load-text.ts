import type { LoadStatus } from "@/lib/rules/planning/load-status";

const LEVEL_LABELS = { normal: "Normal", high: "High", low: "Low" } as const;

/**
 * "High" plus "↑35% vs last week" or "23% under your target" (null when normal): the
 * level fits the row, the reason goes on its own line so it never truncates.
 */
export function loadStatusText(status: LoadStatus): {
  level: string;
  detail: string | null;
} {
  const level = LEVEL_LABELS[status.level];
  if (status.level === "normal") return { level, detail: null };
  const pct = Math.abs(status.changePct);
  const up = status.changePct > 0;
  if (status.basis === "last_week") {
    return { level, detail: `${up ? "↑" : "↓"}${pct}% vs last week` };
  }
  return { level, detail: `${pct}% ${up ? "over" : "under"} your target` };
}
