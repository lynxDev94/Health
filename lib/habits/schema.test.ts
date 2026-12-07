import { describe, expect, it } from "vitest";

import { habitFormFromData, habitFormSchema } from "./schema";

function form(fields: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    for (const v of Array.isArray(value) ? value : [value]) data.append(key, v);
  }
  return habitFormSchema.safeParse(habitFormFromData(data));
}

describe("habitFormSchema", () => {
  it("accepts a daily do-habit and drops fields that don't apply", () => {
    const result = form({
      name: "  Mobility 10 min ",
      type: "do",
      frequency: "daily",
      target: "50",
      days: ["1"],
      challengeDays: "",
    });
    expect(result.success && result.data).toEqual({
      name: "Mobility 10 min",
      type: "do",
      frequency: "daily",
      target: null,
      unit: null,
      step: null,
      per_week_target: null,
      days: null,
      challenge_days: null,
    });
  });

  it("requires target and step for amount habits", () => {
    const result = form({ name: "Steps", type: "amount", frequency: "daily" });
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["target", "step"]));
  });

  it("keeps amount fields for amount habits", () => {
    const result = form({
      name: "Steps",
      type: "amount",
      frequency: "daily",
      target: "8000",
      step: "1000",
      unit: "steps",
    });
    expect(result.success && result.data).toMatchObject({
      target: 8000,
      step: 1000,
      unit: "steps",
    });
  });

  it("treats a whitespace-only unit as no unit", () => {
    const result = form({
      name: "Water",
      type: "amount",
      frequency: "daily",
      target: "8",
      step: "1",
      unit: "   ",
    });
    expect(result.success && result.data.unit).toBeNull();
  });

  it("reads decimal commas and rejects non-numbers", () => {
    const ok = form({
      name: "Water",
      type: "amount",
      frequency: "daily",
      target: "2,5",
      step: " 0,25 ",
    });
    expect(ok.success && ok.data).toMatchObject({ target: 2.5, step: 0.25 });

    const bad = form({
      name: "Water",
      type: "amount",
      frequency: "daily",
      target: "lots",
      step: "1",
    });
    expect(bad.error?.issues[0]?.message).toBe("Enter a number.");
  });

  it("forces avoid habits to be daily", () => {
    expect(
      form({
        name: "No smoking",
        type: "avoid",
        frequency: "per_week",
        perWeekTarget: "2",
      }).success,
    ).toBe(false);
  });

  it("validates per-week and set-day frequency fields", () => {
    expect(
      form({ name: "Box", type: "do", frequency: "per_week" }).success,
    ).toBe(false);
    expect(
      form({ name: "Box", type: "do", frequency: "set_days" }).success,
    ).toBe(false);
    const ok = form({
      name: "Box",
      type: "do",
      frequency: "set_days",
      days: ["5", "1", "1"],
    });
    expect(ok.success && ok.data.days).toEqual([1, 5]);
  });

  it("rejects empty or overlong names and unknown types", () => {
    expect(form({ name: "   ", type: "do", frequency: "daily" }).success).toBe(
      false,
    );
    expect(
      form({ name: "x".repeat(61), type: "do", frequency: "daily" }).success,
    ).toBe(false);
    expect(form({ name: "x", type: "hack", frequency: "daily" }).success).toBe(
      false,
    );
  });
});
