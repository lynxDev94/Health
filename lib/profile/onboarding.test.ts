import { describe, expect, it } from "vitest";

import { firstIncompleteStep } from "./onboarding";
import type { GoalProfile } from "./types";

const complete: GoalProfile = {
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
  accent: "ember",
  colorMode: "dark",
  onboardedAt: null,
};

describe("firstIncompleteStep", () => {
  it("is null when every required answer is set", () => {
    expect(firstIncompleteStep(complete, true)).toBeNull();
  });

  it("points at the earliest step with a gap", () => {
    expect(firstIncompleteStep({ ...complete, heightCm: null }, true)).toBe(
      "about",
    );
    expect(firstIncompleteStep(complete, false)).toBe("about");
    expect(firstIncompleteStep({ ...complete, goalWeightKg: null }, true)).toBe(
      "goal",
    );
    expect(firstIncompleteStep({ ...complete, trainingDays: null }, true)).toBe(
      "training",
    );
  });
});
