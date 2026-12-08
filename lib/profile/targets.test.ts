import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const { targetProfileFrom, targetsOrNull } = await import("./targets");
import type { GoalProfile } from "./types";

const profile: GoalProfile = {
  sex: "male",
  birthYear: 1995,
  heightCm: 183,
  activityLevel: "desk",
  trainingDays: 5,
  alsoDo: [],
  goalDirection: "lose",
  goalWeightKg: 90,
  qualities: [],
  goalContext: null,
  equipment: [],
  kettlebellKg: [],
  injuries: null,
  deficitKcal: 500,
  adjustmentKcal: 0,
  weighInWeekday: 1,
  accent: "volt",
  colorMode: "dark",
  onboardedAt: null,
};

describe("targetProfileFrom", () => {
  it("returns the target inputs when the profile is complete", () => {
    expect(targetProfileFrom(profile)).toMatchObject({
      sex: "male",
      trainingDays: 5,
      deficitKcal: 500,
    });
  });

  it("returns null while a needed field is missing", () => {
    expect(targetProfileFrom({ ...profile, heightCm: null })).toBeNull();
    expect(targetProfileFrom({ ...profile, goalDirection: null })).toBeNull();
  });
});

describe("targetsOrNull", () => {
  it("computes targets (the design example)", () => {
    expect(
      targetsOrNull(targetProfileFrom(profile), 110, "2026-12-08"),
    ).toMatchObject({ kcal: 2550, proteinG: 170 });
  });

  it("is null without a weight or profile", () => {
    expect(targetsOrNull(null, 110, "2026-12-08")).toBeNull();
    expect(
      targetsOrNull(targetProfileFrom(profile), null, "2026-12-08"),
    ).toBeNull();
  });

  it("is null instead of throwing for values the formulas refuse", () => {
    const extreme = targetProfileFrom({
      ...profile,
      sex: "female",
      birthYear: 1920,
      heightCm: 120,
    });
    expect(targetsOrNull(extreme, 30, "2026-12-08")).toBeNull();
  });
});
