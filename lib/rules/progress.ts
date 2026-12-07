/** Share of a target reached, clamped to 0–100 (for progress bars). */
export function percentOf(value: number, target: number): number {
  if (!(target > 0) || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round((value / target) * 100)));
}

/** Amount left until the target; never negative. A missing value counts as 0 eaten. */
export function remaining(value: number, target: number): number {
  if (!(target > 0)) return 0;
  const eaten = Number.isFinite(value) ? Math.max(0, value) : 0;
  return Math.max(0, target - eaten);
}
