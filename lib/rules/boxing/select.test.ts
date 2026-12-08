import { describe, expect, it } from "vitest";

import { COMBOS } from "./combos";
import {
  AT_LEVEL_WEIGHT,
  MIN_POOL,
  callAt,
  callsPerRound,
  roundCalls,
  roundThemes,
  sessionPlan,
  shownCall,
  spokenCall,
  themePool,
  themesForLevel,
} from "./select";
import { THEMES, themeById } from "./themes";
import { FOCUSES, LEVELS } from "./types";

describe("combo library", () => {
  it("has about 50 combos with unique ids", () => {
    expect(COMBOS.length).toBeGreaterThanOrEqual(45);
    expect(new Set(COMBOS.map((c) => c.id)).size).toBe(COMBOS.length);
  });

  it("covers every level and focus", () => {
    for (const level of LEVELS) {
      for (const focus of FOCUSES) {
        expect(
          COMBOS.some((c) => c.level === level && c.focus === focus),
          `${level} ${focus}`,
        ).toBe(true);
      }
    }
  });

  it("marks body shots", () => {
    expect(
      COMBOS.filter((c) => c.moves.some((m) => m.startsWith("b"))).length,
    ).toBeGreaterThan(5);
  });
});

describe("themes", () => {
  it("fill a round at every level they are offered", () => {
    for (const level of LEVELS) {
      for (const theme of THEMES.filter((t) => t.levels.includes(level))) {
        expect(
          themePool(theme, level).length,
          `${theme.id} at ${level}`,
        ).toBeGreaterThanOrEqual(MIN_POOL);
      }
    }
  });

  it("keep harder combos away from beginners", () => {
    const pool = themePool(themeById("free"), "beginner");
    expect(pool.every((c) => c.level === "beginner")).toBe(true);
  });

  it("match what their names say", () => {
    const ids = (id: Parameters<typeof themeById>[0]) =>
      themePool(themeById(id), "advanced").map((c) => c.id);
    expect(ids("jab-only")).toEqual(["1", "1-1", "1-step back", "b1-1"]);
    expect(ids("one-two-slip")).toEqual(
      expect.arrayContaining(["slip-2", "1-2-slip", "slip-slip-2"]),
    );
    expect(ids("body").every((id) => /(^|-)b\d/.test(id))).toBe(true);
    expect(ids("counters").every((id) => /^(slip|roll|pull)/.test(id))).toBe(
      true,
    );
  });

  it("give beginners no uppercuts, counters, speed or power rounds", () => {
    const beginner = themesForLevel("beginner").map((t) => t.id);
    expect(beginner).not.toContain("uppercuts");
    expect(beginner).not.toContain("counters");
    expect(themesForLevel("advanced").map((t) => t.id)).toContain("uppercuts");
  });
});

describe("roundThemes", () => {
  it("warms up, ends on free mix, and varies in between", () => {
    const plan = roundThemes("beginner", 6, "s1");
    expect(plan[0]).toBe("jab-only");
    expect(plan.at(-1)).toBe("free");
    expect(new Set(plan.slice(1, -1)).size).toBe(4);
  });

  it("starts intermediate and advanced on 1-2", () => {
    expect(roundThemes("intermediate", 3, "s")[0]).toBe("one-two");
    expect(roundThemes("advanced", 3, "s")[0]).toBe("one-two");
  });

  it("repeats themes when there are more rounds than themes", () => {
    const plan = roundThemes("beginner", 12, "s");
    expect(plan).toHaveLength(12);
    expect(plan.every(Boolean)).toBe(true);
  });

  it("is one free round for a single round", () => {
    expect(roundThemes("advanced", 1, "s")).toEqual(["free"]);
  });

  it("is the same for the same seed", () => {
    expect(roundThemes("advanced", 8, "abc")).toEqual(
      roundThemes("advanced", 8, "abc"),
    );
  });
});

describe("roundCalls", () => {
  const input = {
    theme: "free" as const,
    level: "intermediate" as const,
    count: 200,
    seed: "session-1",
    round: 2,
  };

  it("is repeatable and never calls the same combo twice in a row", () => {
    const calls = roundCalls(input);
    expect(calls).toEqual(roundCalls(input));
    for (let i = 1; i < calls.length; i++) {
      expect(calls[i]!.id).not.toBe(calls[i - 1]!.id);
    }
  });

  it("only calls combos from the theme at or below the level", () => {
    const calls = roundCalls({ ...input, theme: "body" });
    expect(calls.every((c) => c.moves.some((m) => m.startsWith("b")))).toBe(
      true,
    );
    expect(calls.every((c) => c.level !== "advanced")).toBe(true);
  });

  it("favours combos at the user's level", () => {
    const calls = roundCalls({ ...input, count: 2000 });
    const atLevel = calls.filter((c) => c.level === "intermediate").length;
    const pool = themePool(themeById("free"), "intermediate");
    const atLevelInPool = pool.filter((c) => c.level === "intermediate").length;
    const expected =
      (atLevelInPool * AT_LEVEL_WEIGHT) /
      (atLevelInPool * AT_LEVEL_WEIGHT + (pool.length - atLevelInPool));
    expect(atLevel / calls.length).toBeGreaterThan(expected - 0.08);
  });

  it("differs between rounds", () => {
    expect(roundCalls({ ...input, count: 10 })).not.toEqual(
      roundCalls({ ...input, count: 10, round: 3 }),
    );
  });
});

describe("calls", () => {
  const combo = COMBOS.find((c) => c.id === "1-2-b3")!;

  it("reads out body shots", () => {
    expect(spokenCall(combo)).toBe("one, two, body three");
  });

  it("shows a compact call", () => {
    expect(shownCall(combo)).toBe("1 · 2 · B3");
  });

  it("fit the round at the chosen pace", () => {
    expect(callsPerRound(180, 6)).toBe(29);
    expect(callsPerRound(180, 4)).toBe(44);
    expect(callsPerRound(3, 4)).toBe(0);
  });
});

describe("sessionPlan and callAt", () => {
  const plan = sessionPlan({
    level: "beginner",
    pace: 6,
    rounds: 3,
    workSeconds: 60,
    seed: "s",
  });

  it("plans a theme and a round's worth of calls per round", () => {
    expect(plan.themes).toEqual(["jab-only", expect.any(String), "free"]);
    expect(plan.calls.map((c) => c.length)).toEqual([9, 9, 9]);
  });

  it("announces the theme first, then calls combos from it", () => {
    expect(callAt(plan, 1, 0)).toEqual({
      kind: "theme",
      theme: themeById("jab-only"),
    });
    const call = callAt(plan, 1, 1);
    expect(call?.kind).toBe("combo");
    expect(
      call?.kind === "combo" && themeById("jab-only").matches(call.combo),
    ).toBe(true);
  });

  it("is null past the round or the session", () => {
    expect(callAt(plan, 1, 10)).toBeNull();
    expect(callAt(plan, 4, 0)).toBeNull();
  });
});

describe("edge cases", () => {
  it("plans a warm-up and free mix for two rounds", () => {
    expect(roundThemes("beginner", 2, "s")).toEqual(["jab-only", "free"]);
    expect(roundThemes("advanced", 2, "s")).toEqual(["one-two", "free"]);
  });

  it("calls nothing when no call fits", () => {
    expect(
      roundCalls({
        theme: "free",
        level: "beginner",
        count: 0,
        seed: "s",
        round: 1,
      }),
    ).toEqual([]);
  });

  it("has no call before the bell", () => {
    const plan = sessionPlan({
      level: "beginner",
      pace: 6,
      rounds: 2,
      workSeconds: 60,
      seed: "s",
    });
    expect(callAt(plan, 1, -1)).toBeNull();
  });

  it("says defense and footwork moves as words", () => {
    const combo = COMBOS.find((c) => c.id === "1-step back");
    expect(combo && spokenCall(combo)).toBe("one, step back");
    const slip = COMBOS.find((c) => c.moves.includes("slip"))!;
    expect(spokenCall(slip)).toContain("slip");
    expect(spokenCall(slip)).not.toContain("undefined");
  });

  it("ids every combo by its moves", () => {
    for (const c of COMBOS) expect(c.id).toBe(c.moves.join("-"));
  });
});
