// Built-in shadowboxing combos. Numbers: 1 jab, 2 cross, 3 lead hook, 4 rear hook,
// 5 lead uppercut, 6 rear uppercut.
export type Combo = { call: string; cue: string };

export const BOXING_COMBOS: readonly Combo[] = [
  { call: "One, two", cue: "Jab, cross. Snap it back to guard." },
  {
    call: "One, one, two",
    cue: "Double jab, cross. Step in on the second jab.",
  },
  {
    call: "One, two, three",
    cue: "Jab, cross, hook, then move out. Keep hands up.",
  },
  {
    call: "One, two, three, two",
    cue: "Jab, cross, hook, cross. Turn the hips.",
  },
  { call: "Slip, slip, two", cue: "Slip right, slip left, cross." },
  { call: "One, six, three, two", cue: "Jab, rear uppercut, hook, cross." },
  {
    call: "Three, two, roll",
    cue: "Hook, cross, roll under, come back up in guard.",
  },
  {
    call: "Jab, pivot",
    cue: "Jab, pivot off the lead foot, reset your stance.",
  },
  { call: "Five, four, three", cue: "Lead uppercut, rear hook, lead hook." },
  { call: "Body, head", cue: "Jab to the body, cross to the head." },
];

export const COMBO_INTERVALS = [15, 30, 45] as const;

/** Combo for the n-th call in a session (cycles through the list). */
export function comboAt(index: number): Combo {
  const combo =
    BOXING_COMBOS[
      ((index % BOXING_COMBOS.length) + BOXING_COMBOS.length) %
        BOXING_COMBOS.length
    ];
  if (!combo) throw new Error("No combos defined.");
  return combo;
}
