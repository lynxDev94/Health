export const MILESTONE_STEP_KG = 5;

/** Whole multiples of 5 kg strictly between the start and the goal, from the start's side. */
export function milestoneMarks(startKg: number, goalKg: number): number[] {
  const down = goalKg < startKg;
  const marks: number[] = [];
  let mark = down
    ? Math.ceil(goalKg / MILESTONE_STEP_KG) * MILESTONE_STEP_KG
    : Math.floor(goalKg / MILESTONE_STEP_KG) * MILESTONE_STEP_KG;
  while (down ? mark < startKg : mark > startKg) {
    if (mark !== goalKg) marks.push(mark);
    mark += down ? MILESTONE_STEP_KG : -MILESTONE_STEP_KG;
  }
  return marks.sort((a, b) => (down ? b - a : a - b));
}

/** Share of the way from start to goal, 0–1. */
export function goalProgress(
  startKg: number,
  currentKg: number,
  goalKg: number,
): number {
  if (startKg === goalKg) return 1;
  const share = (startKg - currentKg) / (startKg - goalKg);
  return Math.min(1, Math.max(0, share));
}

/** Milestones reached so far (passed on the way from start to goal). */
export function milestonesReached(
  startKg: number,
  currentKg: number,
  goalKg: number,
): number[] {
  const down = goalKg < startKg;
  return milestoneMarks(startKg, goalKg).filter((mark) =>
    down ? currentKg <= mark : currentKg >= mark,
  );
}
