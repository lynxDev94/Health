import type { Combo, Focus, Level, Move, Punch } from "./types";

export type ThemeId =
  | "jab-only"
  | "one-two"
  | "one-two-slip"
  | "hooks"
  | "body"
  | "defense"
  | "footwork"
  | "uppercuts"
  | "counters"
  | "speed"
  | "power"
  | "free";

export type Theme = {
  id: ThemeId;
  /** shown on the round card */
  name: string;
  /** read out at the start of the round */
  spoken: string;
  /** levels that get this theme in their rounds */
  levels: readonly Level[];
  matches: (combo: Combo) => boolean;
};

const PUNCHES = new Set<string>(["1", "2", "3", "4", "5", "6"]);
const isPunch = (s: string): s is Punch => PUNCHES.has(s);
const DEFENSE = new Set<Move>(["slip", "roll", "pull", "step back"]);
// Step back is both: it takes you out of range (defense) by moving your feet.
const FOOTWORK = new Set<Move>(["step in", "pivot", "step back"]);
const HEAD_MOVEMENT = new Set<Move>(["slip", "roll", "pull"]);

/** The punch number of a move ("b3" → "3"), or null for defense and footwork. */
export function punchOf(move: Move): Punch | null {
  const number = move.startsWith("b") ? move.slice(1) : move;
  return isPunch(number) ? number : null;
}

const punches = (c: Combo) =>
  c.moves.map(punchOf).filter((p): p is Punch => p !== null);
const onlyPunches = (c: Combo, allowed: Punch[]) =>
  punches(c).every((p) => allowed.includes(p));
const has = (c: Combo, moves: Set<Move>) => c.moves.some((m) => moves.has(m));
const isBody = (m: Move) => m.startsWith("b");
const byFocus = (focus: Focus) => (c: Combo) => c.focus === focus;

const ALL: readonly Level[] = ["beginner", "intermediate", "advanced"];
const FROM_INTERMEDIATE: readonly Level[] = ["intermediate", "advanced"];

/** In order of difficulty; the warm-up and the last round are chosen separately. */
export const THEMES: readonly Theme[] = [
  {
    id: "jab-only",
    name: "Jab only",
    spoken: "Jab only",
    levels: ["beginner"],
    // Jabs to head or body, moving is fine; no slips, rolls or pulls.
    matches: (c) => onlyPunches(c, ["1"]) && !has(c, HEAD_MOVEMENT),
  },
  {
    id: "one-two",
    name: "1-2",
    spoken: "One-two",
    levels: ALL,
    matches: (c) =>
      onlyPunches(c, ["1", "2"]) &&
      punches(c).includes("2") &&
      !has(c, DEFENSE) &&
      !c.moves.some(isBody),
  },
  {
    id: "one-two-slip",
    name: "1-2 + slip",
    spoken: "One-two and slip",
    levels: ALL,
    matches: (c) => onlyPunches(c, ["1", "2"]) && c.moves.includes("slip"),
  },
  {
    id: "hooks",
    name: "Hooks",
    spoken: "Hooks",
    levels: ALL,
    matches: (c) => punches(c).some((p) => p === "3" || p === "4"),
  },
  {
    id: "body",
    name: "Body work",
    spoken: "Body work",
    levels: ALL,
    matches: (c) => c.moves.some(isBody),
  },
  {
    id: "defense",
    name: "Defense",
    spoken: "Defense",
    levels: ALL,
    matches: (c) => has(c, DEFENSE),
  },
  {
    id: "footwork",
    name: "Footwork",
    spoken: "Footwork",
    levels: ALL,
    matches: (c) => has(c, FOOTWORK),
  },
  {
    id: "uppercuts",
    name: "Uppercuts",
    spoken: "Uppercuts",
    levels: FROM_INTERMEDIATE,
    matches: (c) => punches(c).some((p) => p === "5" || p === "6"),
  },
  {
    id: "counters",
    name: "Defend, then counter",
    spoken: "Defend, then counter",
    levels: FROM_INTERMEDIATE,
    matches: (c) => c.moves[0] !== undefined && DEFENSE.has(c.moves[0]),
  },
  {
    id: "speed",
    name: "Speed",
    spoken: "Speed. Fast hands",
    levels: FROM_INTERMEDIATE,
    matches: byFocus("speed"),
  },
  {
    id: "power",
    name: "Power",
    spoken: "Power. Sit down on your punches",
    levels: FROM_INTERMEDIATE,
    matches: byFocus("power"),
  },
  {
    id: "free",
    name: "Free mix",
    spoken: "Free mix. Everything you've got",
    levels: ALL,
    matches: () => true,
  },
];

export function themeById(id: ThemeId): Theme {
  const theme = THEMES.find((t) => t.id === id);
  if (!theme) throw new Error(`Unknown theme ${id}.`);
  return theme;
}
