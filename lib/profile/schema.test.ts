import { describe, expect, it } from "vitest";

import {
  aboutSchema,
  goalWeightError,
  targetSettingsSchema,
  trainingSchema,
} from "./schema";

const about = {
  sex: "male",
  birthYear: "1995",
  heightCm: "183,4",
  activityLevel: "desk",
};

describe("aboutSchema", () => {
  it("parses the form, with a decimal comma for height", () => {
    expect(aboutSchema.parse(about)).toEqual({
      sex: "male",
      birthYear: 1995,
      heightCm: 183.4,
      activityLevel: "desk",
    });
  });

  it("limits the birth year to 1920 … 13 years ago", () => {
    const tooYoung = new Date().getUTCFullYear() - 12;
    expect(
      aboutSchema.safeParse({ ...about, birthYear: String(tooYoung) }).success,
    ).toBe(false);
    expect(
      aboutSchema.safeParse({
        ...about,
        birthYear: String(tooYoung - 1),
      }).success,
    ).toBe(true);
    expect(aboutSchema.safeParse({ ...about, birthYear: "1919" }).success).toBe(
      false,
    );
  });

  it("limits height to 120–230 cm", () => {
    expect(aboutSchema.safeParse({ ...about, heightCm: "119" }).success).toBe(
      false,
    );
    expect(aboutSchema.safeParse({ ...about, heightCm: "231" }).success).toBe(
      false,
    );
  });
});

describe("trainingSchema", () => {
  const training = {
    trainingDays: "4",
    equipment: ["gym", "kettlebells"],
    kettlebellKg: ["24", "16", "16"],
    alsoDo: [],
    injuries: "",
  };

  it("keeps bell sizes sorted and unique when kettlebells are ticked", () => {
    expect(trainingSchema.parse(training)).toMatchObject({
      trainingDays: 4,
      kettlebellKg: [16, 24],
      injuries: null,
    });
  });

  it("drops bell sizes without kettlebells", () => {
    expect(
      trainingSchema.parse({ ...training, equipment: ["gym"] }).kettlebellKg,
    ).toEqual([]);
  });

  it("refuses unknown bell sizes", () => {
    expect(
      trainingSchema.safeParse({ ...training, kettlebellKg: ["15"] }).success,
    ).toBe(false);
  });
});

describe("targetSettingsSchema", () => {
  it("accepts only the offered deficits and weekdays 1–7", () => {
    expect(
      targetSettingsSchema.parse({ deficitKcal: "400", weighInWeekday: "1" }),
    ).toEqual({ deficitKcal: 400, weighInWeekday: 1 });
    expect(
      targetSettingsSchema.safeParse({
        deficitKcal: "420",
        weighInWeekday: "1",
      }).success,
    ).toBe(false);
    expect(
      targetSettingsSchema.safeParse({
        deficitKcal: "400",
        weighInWeekday: "8",
      }).success,
    ).toBe(false);
  });
});

describe("goalWeightError", () => {
  it("needs a lower goal to lose and a higher one to gain", () => {
    expect(goalWeightError("lose", 90, 110)).toBeNull();
    expect(goalWeightError("lose", 110, 110)).toMatch(/below/);
    expect(goalWeightError("gain", 80, 85)).toMatch(/above/);
    expect(goalWeightError("gain", 90, 85)).toBeNull();
  });

  it("allows any goal for maintain or without a current weight", () => {
    expect(goalWeightError("maintain", 70, 90)).toBeNull();
    expect(goalWeightError("lose", 120, null)).toBeNull();
  });
});
