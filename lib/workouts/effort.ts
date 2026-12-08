/** Plain-language bands for the 1–10 "how hard was it?" scale (RPE). */
export const EFFORT_BANDS = [
  { from: 1, to: 2, label: "Very easy", hint: "barely felt it" },
  { from: 3, to: 4, label: "Easy", hint: "could chat the whole time" },
  { from: 5, to: 6, label: "Moderate", hint: "working, still comfortable" },
  { from: 7, to: 8, label: "Hard", hint: "2–3 reps or minutes left in you" },
  { from: 9, to: 10, label: "All-out", hint: "nothing left" },
] as const;

export type EffortBand = (typeof EFFORT_BANDS)[number];

export function effortBand(rpe: number): EffortBand {
  const band = EFFORT_BANDS.find((b) => rpe >= b.from && rpe <= b.to);
  if (!band) throw new RangeError(`Effort must be 1–10, got ${rpe}.`);
  return band;
}

/** "7 · Hard: 2–3 reps or minutes left in you" */
export function effortText(rpe: number): string {
  const band = effortBand(rpe);
  return `${rpe} · ${band.label}: ${band.hint}`;
}

/** "Training load 315 (45 min × 7)": what a session adds to the week. */
export function loadText(load: number, minutes: number, rpe: number): string {
  return `Training load ${load} (${minutes} min × ${rpe})`;
}
