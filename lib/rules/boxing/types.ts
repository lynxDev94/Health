export const LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type Level = (typeof LEVELS)[number];

export const FOCUSES = [
  "speed",
  "power",
  "defense",
  "body",
  "footwork",
] as const;
export type Focus = (typeof FOCUSES)[number];

/** 1 jab, 2 cross, 3 lead hook, 4 rear hook, 5 lead uppercut, 6 rear uppercut. */
export type Punch = "1" | "2" | "3" | "4" | "5" | "6";
/** A punch to the body: "b3" is a lead hook to the body. */
export type BodyPunch = `b${Punch}`;
export type Defense = "slip" | "roll" | "pull" | "step back";
export type Footwork = "step in" | "pivot";
export type Move = Punch | BodyPunch | Defense | Footwork;

export type Combo = {
  /** the moves joined with "-", e.g. "1-2-b3-slip" */
  id: string;
  moves: readonly Move[];
  level: Level;
  focus: Focus;
};
