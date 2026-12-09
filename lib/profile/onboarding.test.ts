import { describe, expect, it } from "vitest";

import {
  DEFAULT_RETURN_PATH,
  firstIncompleteStep,
  onboardingReturnPath,
  reentryFor,
  stepPath,
} from "./onboarding";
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

describe("stepPath", () => {
  it("keeps where re-entered onboarding returns to", () => {
    expect(stepPath("goal")).toBe("/onboarding/goal");
    expect(stepPath("goal", "/settings")).toBe(
      "/onboarding/goal?from=%2Fsettings",
    );
  });
});

describe("onboardingReturnPath", () => {
  it("defaults to Settings", () => {
    expect(onboardingReturnPath(undefined)).toBe(DEFAULT_RETURN_PATH);
    expect(onboardingReturnPath("")).toBe(DEFAULT_RETURN_PATH);
    expect(onboardingReturnPath(["/body"])).toBe(DEFAULT_RETURN_PATH);
  });

  it("returns to a same-origin page", () => {
    expect(onboardingReturnPath("/body")).toBe("/body");
    expect(onboardingReturnPath("/")).toBe("/");
  });

  it("refuses other sites and onboarding itself", () => {
    expect(onboardingReturnPath("https://evil.example")).toBe(
      DEFAULT_RETURN_PATH,
    );
    expect(onboardingReturnPath("//evil.example")).toBe(DEFAULT_RETURN_PATH);
    expect(onboardingReturnPath("/onboarding/goal")).toBe(DEFAULT_RETURN_PATH);
    expect(onboardingReturnPath("/./onboarding/goal")).toBe(
      DEFAULT_RETURN_PATH,
    );
    expect(onboardingReturnPath("/x/../onboarding")).toBe(DEFAULT_RETURN_PATH);
    expect(onboardingReturnPath("/onboarding")).toBe(DEFAULT_RETURN_PATH);
    expect(onboardingReturnPath("/login")).toBe(DEFAULT_RETURN_PATH);
  });
});

describe("reentryFor", () => {
  it("is null for first-time onboarding", () => {
    expect(reentryFor(null, "/body")).toBeNull();
  });

  it("returns to the given page, or Settings", () => {
    const onboardedAt = "2026-01-01T00:00:00Z";
    expect(reentryFor(onboardedAt, "/body")).toEqual({ returnTo: "/body" });
    expect(reentryFor(onboardedAt, undefined)).toEqual({
      returnTo: DEFAULT_RETURN_PATH,
    });
  });
});
