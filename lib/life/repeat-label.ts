import type { RepeatRule } from "@/lib/rules/gtd/recurrence";

/** Monday first, as ISO weekdays 1–7. */
export const WEEKDAY_SHORT = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
] as const;

/** "Daily", "Weekly · Mon, Thu", "Monthly · day 31", "Every 3 days after done". */
export function repeatLabel(rule: RepeatRule): string {
  switch (rule.kind) {
    case "daily":
      return "Daily";
    case "weekly":
      return rule.weekdays.length === 7
        ? "Every day"
        : `Weekly · ${rule.weekdays.map((day) => WEEKDAY_SHORT[day - 1]).join(", ")}`;
    case "monthly":
      return `Monthly · day ${rule.monthDay}`;
    case "after_completion":
      return rule.everyDays === 1
        ? "Every day after done"
        : `Every ${rule.everyDays} days after done`;
  }
}
