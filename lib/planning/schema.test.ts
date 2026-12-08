import { describe, expect, it } from "vitest";

import {
  parseSwapOption,
  swapOptionKey,
  targetsSchema,
  templateSchema,
} from "./schema";

const ID = "8a4f2d0e-3b1c-4d5e-9f6a-7b8c9d0e1f2a";

describe("parseSwapOption", () => {
  it("reads routine, type, move and rest options", () => {
    expect(parseSwapOption(`routine:${ID}`)).toEqual({
      kind: "routine",
      routineId: ID,
    });
    expect(parseSwapOption("type:boxing")).toEqual({
      kind: "type",
      type: "boxing",
    });
    expect(parseSwapOption("move")).toEqual({ kind: "move" });
    expect(parseSwapOption("rest")).toEqual({ kind: "rest" });
  });

  it("rejects anything else", () => {
    for (const value of [
      undefined,
      "",
      "routine:nope",
      "type:swimming",
      "gym",
    ]) {
      expect(parseSwapOption(value)).toBeNull();
    }
  });

  it("round-trips through swapOptionKey", () => {
    for (const key of [`routine:${ID}`, "type:mobility", "move", "rest"]) {
      expect(swapOptionKey(parseSwapOption(key)!)).toBe(key);
    }
  });
});

describe("targetsSchema", () => {
  const base = {
    programId: ID,
    strength: 3,
    conditioning: 3,
    mobility: 1,
    load: 650,
    push: 2,
    pull: 2,
    squat: 2,
    hinge: 2,
  };

  it("accepts the defaults and rejects out-of-range values", () => {
    expect(targetsSchema.safeParse(base).success).toBe(true);
    expect(targetsSchema.safeParse({ ...base, mobility: 15 }).success).toBe(
      false,
    );
    expect(targetsSchema.safeParse({ ...base, push: 8 }).success).toBe(false);
    expect(targetsSchema.safeParse({ ...base, load: 1.5 }).success).toBe(false);
  });
});

describe("templateSchema", () => {
  const day = (weekday: number) => ({
    weekday,
    type: null,
    title: "",
    routineId: null,
    minutes: null,
    note: " ",
  });

  it("needs exactly one entry per weekday and blanks text", () => {
    const parsed = templateSchema.parse({
      programId: ID,
      days: [1, 2, 3, 4, 5, 6, 7].map(day),
    });
    expect(parsed.days[0]).toMatchObject({ title: null, note: null });
    expect(
      templateSchema.safeParse({
        programId: ID,
        days: [1, 1, 3, 4, 5, 6, 7].map(day),
      }).success,
    ).toBe(false);
  });
});
