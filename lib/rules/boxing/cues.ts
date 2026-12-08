import { CALL_PACES, type CallPace, type SessionPlan, callAt } from "./select";

/** Which call of a work round is due: 0 at the bell (the theme), then one every pace. */
export function callIndexAt(
  phaseStartMs: number,
  elapsedMs: number,
  pace: CallPace,
): number {
  return Math.floor((elapsedMs - phaseStartMs) / (pace * 1000));
}

/**
 * Key a call is played under, once. The pace is part of combo keys: switching to a
 * slower pace mid-round lowers the index, and without it the next calls would count
 * as already played. The theme has its own key so a pace switch doesn't repeat it.
 */
export function callCueKey(phaseIndex: number, n: number, pace: CallPace) {
  return n === 0 ? `theme-${phaseIndex}` : `call-${phaseIndex}-${pace}-${n}`;
}

/** Ms until the next call of the round, or null when the bell comes first. */
export function untilNextCallMs(input: {
  plan: SessionPlan;
  round: number;
  phaseStartMs: number;
  elapsedMs: number;
  pace: CallPace;
}): number | null {
  const n = callIndexAt(input.phaseStartMs, input.elapsedMs, input.pace);
  if (!callAt(input.plan, input.round, n + 1)) return null;
  return input.phaseStartMs + (n + 1) * input.pace * 1000 - input.elapsedMs;
}

/** The next pace on the pace button, wrapping around. */
export function nextPace(pace: CallPace): CallPace {
  return CALL_PACES[(CALL_PACES.indexOf(pace) + 1) % CALL_PACES.length]!;
}
