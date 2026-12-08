import { describe, expect, it } from "vitest";

import { callCueKey, callIndexAt, nextPace, untilNextCallMs } from "./cues";
import { sessionPlan } from "./select";

describe("callIndexAt", () => {
  it("is 0 at the bell, then counts one per pace", () => {
    expect(callIndexAt(10_000, 10_000, 6)).toBe(0);
    expect(callIndexAt(10_000, 15_999, 6)).toBe(0);
    expect(callIndexAt(10_000, 16_000, 6)).toBe(1);
    expect(callIndexAt(10_000, 40_000, 6)).toBe(5);
  });
});

describe("callCueKey", () => {
  it("gives the theme one key whatever the pace", () => {
    expect(callCueKey(2, 0, 4)).toBe(callCueKey(2, 0, 8));
  });

  it("gives combo calls fresh keys after a switch to a slower pace", () => {
    // 30 s in at pace 6, calls 1–5 played; at pace 8 the index drops to 3.
    const played = new Set([1, 2, 3, 4, 5].map((n) => callCueKey(0, n, 6)));
    const n = callIndexAt(0, 30_000, 8);
    expect(n).toBe(3);
    expect(played.has(callCueKey(0, n, 8))).toBe(false);
  });

  it("is the same key when the same call comes due again (reload)", () => {
    expect(callCueKey(1, 4, 6)).toBe(callCueKey(1, 4, 6));
    expect(callCueKey(1, 4, 6)).not.toBe(callCueKey(1, 5, 6));
  });
});

describe("untilNextCallMs", () => {
  const plan = sessionPlan({
    level: "beginner",
    pace: 6,
    rounds: 2,
    workSeconds: 60,
    seed: "s",
  });

  it("counts down to the next call", () => {
    expect(
      untilNextCallMs({
        plan,
        round: 1,
        phaseStartMs: 0,
        elapsedMs: 7_500,
        pace: 6,
      }),
    ).toBe(4_500);
  });

  it("is null on the last call of the round", () => {
    // 9 calls at pace 6 in 60 s: the last at 54 s.
    expect(
      untilNextCallMs({
        plan,
        round: 1,
        phaseStartMs: 0,
        elapsedMs: 55_000,
        pace: 6,
      }),
    ).toBeNull();
  });
});

describe("nextPace", () => {
  it("cycles through the paces", () => {
    expect([4, 5, 6, 8].map((p) => nextPace(p as 4))).toEqual([5, 6, 8, 4]);
  });
});
