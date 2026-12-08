import type { GoalDirection } from "@/lib/rules/nutrition/types";

/** "About 0.4 kg a week. Adjusted every 4 weeks from your weigh-ins." */
export function paceText(
  direction: GoalDirection,
  paceKgPerWeek: number,
): string {
  if (direction === "maintain")
    return "Holds your weight. Check your weigh-ins weekly.";
  const kg = Math.abs(paceKgPerWeek).toFixed(
    Math.abs(paceKgPerWeek) < 0.1 ? 2 : 1,
  );
  const tail =
    direction === "lose" ? " Adjusted every 4 weeks from your weigh-ins." : "";
  return `About ${kg} kg a week.${tail}`;
}

/** "~0.4 kg/wk" for compact tiles. */
export function paceShort(
  direction: GoalDirection,
  paceKgPerWeek: number,
): string {
  if (direction === "maintain") return "Hold";
  return `~${Math.abs(paceKgPerWeek).toFixed(1)} kg/wk`;
}
