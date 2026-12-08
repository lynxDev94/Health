import { describe, expect, it } from "vitest";

import { targetsFromTrainingDays } from "./targets-from-days";

describe("targetsFromTrainingDays", () => {
  it("splits days between strength and conditioning", () => {
    expect(targetsFromTrainingDays(5)).toEqual({
      strength: 3,
      conditioning: 2,
      mobility: 1,
      load: 650,
      families: { push: 2, pull: 2, squat: 2, hinge: 2 },
    });
  });

  it("asks each pattern once a week with a single strength session", () => {
    expect(targetsFromTrainingDays(2)).toMatchObject({
      strength: 1,
      conditioning: 1,
      load: 260,
      families: { push: 1, pull: 1, squat: 1, hinge: 1 },
    });
  });

  it("rejects 0 or more than 7 days", () => {
    expect(() => targetsFromTrainingDays(0)).toThrow();
    expect(() => targetsFromTrainingDays(8)).toThrow();
  });
});
