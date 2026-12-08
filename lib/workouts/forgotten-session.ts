import { isLongSession } from "@/lib/rules/workouts/finish-time";

import { formatHoursMinutes } from "./format";

/**
 * A session open over 4 hours was probably left running: the warning to show for it,
 * or null. Reads the clock, so call it from dynamic (per-request) server code.
 */
export function forgottenSessionWarning(startedAt: string): string | null {
  const startedAtMs = Date.parse(startedAt);
  const nowMs = Date.now();
  if (!isLongSession(startedAtMs, nowMs)) return null;
  return `Open for ${formatHoursMinutes(nowMs - startedAtMs)}. Finish it and confirm when you stopped.`;
}
