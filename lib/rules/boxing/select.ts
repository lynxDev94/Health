import { assertInt } from "../guards";
import { COMBOS } from "./combos";
import { THEMES, type Theme, type ThemeId, punchOf, themeById } from "./themes";
import { type Combo, LEVELS, type Level, type Move, type Punch } from "./types";

/** A theme needs at least this many combos at a level to fill a round. */
export const MIN_POOL = 3;
/** Combos at the user's own level come up this many times more than easier ones. */
export const AT_LEVEL_WEIGHT = 3;
/** Seconds between combo calls the user can pick. */
export const CALL_PACES = [4, 5, 6, 8] as const;
export type CallPace = (typeof CALL_PACES)[number];
export const DEFAULT_PACE: CallPace = 6;

const rank = (level: Level) => LEVELS.indexOf(level);

/** Combos for a theme at a level: the theme's matches at or below that level. */
export function themePool(
  theme: Theme,
  level: Level,
  combos: readonly Combo[] = COMBOS,
): Combo[] {
  return combos.filter((c) => rank(c.level) <= rank(level) && theme.matches(c));
}

/** Themes a level gets, in order, leaving out any without enough combos. */
export function themesForLevel(level: Level): Theme[] {
  return THEMES.filter(
    (t) => t.levels.includes(level) && themePool(t, level).length >= MIN_POOL,
  );
}

/**
 * A theme per round: a warm-up first (jab only for beginners, 1-2 otherwise), "Free
 * mix" last, and the level's other themes in between, shuffled by `seed` and repeated
 * when there are more rounds than themes.
 */
export function roundThemes(
  level: Level,
  rounds: number,
  seed: string,
): ThemeId[] {
  assertInt("rounds", rounds, 1, 50);
  const warmUp: ThemeId = level === "beginner" ? "jab-only" : "one-two";
  if (rounds === 1) return ["free"];
  const middle = shuffle(
    themesForLevel(level)
      .map((t) => t.id)
      .filter((id) => id !== warmUp && id !== "free"),
    random(`${seed}:themes`),
  );
  const between = Array.from(
    { length: rounds - 2 },
    (_, i) => middle[i % middle.length] ?? "free",
  );
  return [warmUp, ...between, "free"];
}

/**
 * The combos called in one round, in order: picked from the theme's pool with combos at
 * the user's level weighted up, never the same one twice in a row. Same seed, same
 * calls, so a reloaded timer calls what it called before.
 */
export function roundCalls(input: {
  theme: ThemeId;
  level: Level;
  count: number;
  seed: string;
  round: number;
}): Combo[] {
  const pool = themePool(themeById(input.theme), input.level);
  if (pool.length === 0) return [];
  const weights = pool.map((c) =>
    c.level === input.level ? AT_LEVEL_WEIGHT : 1,
  );
  const next = random(`${input.seed}:${input.round}`);
  const calls: Combo[] = [];
  let last = -1;
  for (let i = 0; i < input.count; i++) {
    let index = pickWeighted(weights, next());
    if (index === last && pool.length > 1) {
      index =
        (index + 1 + Math.floor(next() * (pool.length - 1))) % pool.length;
    }
    calls.push(pool[index]!);
    last = index;
  }
  return calls;
}

/** How many calls fit in a work round at a pace (the first comes one pace in). */
export function callsPerRound(workSeconds: number, pace: CallPace): number {
  return Math.max(0, Math.floor((workSeconds - 1) / pace));
}

const SPOKEN: Record<Punch, string> = {
  "1": "one",
  "2": "two",
  "3": "three",
  "4": "four",
  "5": "five",
  "6": "six",
};

function spokenMove(move: Move): string {
  const punch = punchOf(move);
  if (!punch) return move;
  return move.startsWith("b") ? `body ${SPOKEN[punch]}` : SPOKEN[punch];
}

/** What the voice says: "one, two, body three, slip". */
export function spokenCall(combo: Combo): string {
  return combo.moves.map(spokenMove).join(", ");
}

/** What the screen shows: "1 · 2 · B3 · SLIP". */
export function shownCall(combo: Combo): string {
  return combo.moves.map((m) => m.toUpperCase()).join(" · ");
}

function pickWeighted(weights: readonly number[], r: number): number {
  const total = weights.reduce((sum, w) => sum + w, 0);
  let target = r * total;
  for (let i = 0; i < weights.length; i++) {
    target -= weights[i]!;
    if (target < 0) return i;
  }
  return weights.length - 1;
}

function shuffle<T>(items: readonly T[], next: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Seeded random numbers in [0, 1): FNV-1a hash of the seed into mulberry32. */
function random(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shadowboxing session: each round's theme and the combos it calls, in order. */
export type SessionPlan = { themes: ThemeId[]; calls: Combo[][] };

export function sessionPlan(input: {
  level: Level;
  pace: CallPace;
  rounds: number;
  workSeconds: number;
  seed: string;
}): SessionPlan {
  const themes = roundThemes(input.level, input.rounds, input.seed);
  const count = callsPerRound(input.workSeconds, input.pace);
  return {
    themes,
    calls: themes.map((theme, i) =>
      roundCalls({
        theme,
        level: input.level,
        count,
        seed: input.seed,
        round: i + 1,
      }),
    ),
  };
}

export type Call =
  | { kind: "theme"; theme: Theme }
  | { kind: "combo"; combo: Combo; theme: Theme };

/**
 * The n-th call of a round (1-based round): n = 0 announces the theme at the bell,
 * then a combo every pace. Null past the round's last call.
 */
export function callAt(
  plan: SessionPlan,
  round: number,
  n: number,
): Call | null {
  const id = plan.themes[round - 1];
  if (!id || n < 0) return null;
  const theme = themeById(id);
  if (n === 0) return { kind: "theme", theme };
  const combo = plan.calls[round - 1]?.[n - 1];
  return combo ? { kind: "combo", combo, theme } : null;
}
