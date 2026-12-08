import { assertInt } from "./guards";

export type SessionLoadInput = { rpe: number; durationSeconds: number };

/** Session load (session-RPE method): RPE × minutes, rounded to a whole number. */
export function sessionLoad({
  rpe,
  durationSeconds,
}: SessionLoadInput): number {
  assertInt("rpe", rpe, 1, 10);
  assertInt("durationSeconds", durationSeconds, 0, 86_400);
  return Math.round(rpe * (durationSeconds / 60));
}
