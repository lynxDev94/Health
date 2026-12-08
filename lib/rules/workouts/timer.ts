import { assertInt } from "./guards";

export type TimerConfig = {
  rounds: number;
  workSeconds: number;
  restSeconds: number;
};

export type Phase = {
  kind: "work" | "rest";
  /** 1-based round number */
  round: number;
  startMs: number;
  endMs: number;
};

export const WARNING_SECONDS = 10;

/** Work and rest phases back to back. No rest after the last round. */
export function buildSchedule(config: TimerConfig): Phase[] {
  const { rounds, workSeconds, restSeconds } = config;
  assertInt("rounds", rounds, 1, 100);
  assertInt("workSeconds", workSeconds, 5, 3600);
  assertInt("restSeconds", restSeconds, 0, 3600);
  const phases: Phase[] = [];
  let at = 0;
  for (let round = 1; round <= rounds; round += 1) {
    phases.push({
      kind: "work",
      round,
      startMs: at,
      endMs: (at += workSeconds * 1000),
    });
    if (round < rounds && restSeconds > 0) {
      phases.push({
        kind: "rest",
        round,
        startMs: at,
        endMs: (at += restSeconds * 1000),
      });
    }
  }
  return phases;
}

export function totalMs(schedule: readonly Phase[]): number {
  return schedule.at(-1)?.endMs ?? 0;
}

export type TimerState =
  | {
      done: false;
      phase: Phase;
      index: number;
      remainingMs: number;
      warning: boolean;
    }
  | { done: true };

/**
 * Where the timer is after `elapsedMs`. Elapsed time comes from timestamps
 * (start time minus paused time), so a throttled tab never drifts.
 */
export function stateAt(
  schedule: readonly Phase[],
  elapsedMs: number,
): TimerState {
  const index = schedule.findIndex((phase) => elapsedMs < phase.endMs);
  const phase = schedule[index];
  if (index === -1 || !phase) return { done: true };
  const remainingMs = phase.endMs - Math.max(elapsedMs, phase.startMs);
  const warning =
    phase.kind === "work" &&
    remainingMs <= WARNING_SECONDS * 1000 &&
    phase.endMs - phase.startMs > WARNING_SECONDS * 1000;
  return { done: false, phase, index, remainingMs, warning };
}
