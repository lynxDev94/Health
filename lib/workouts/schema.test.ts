import { describe, expect, it } from "vitest";

import { manualLogSchema } from "./schema";

const base = {
  sessionId: "8a4f2d0e-3b1c-4d5e-9f6a-7b8c9d0e1f2a",
  durationMinutes: 45,
  rpe: 6,
};

describe("manualLogSchema", () => {
  it("accepts 1 to 360 whole minutes", () => {
    for (const durationMinutes of [1, 45, 360]) {
      expect(
        manualLogSchema.safeParse({ ...base, durationMinutes }).success,
      ).toBe(true);
    }
  });

  it("rejects zero, fractional or over-long durations", () => {
    for (const durationMinutes of [0, 12.5, 361, -5]) {
      expect(
        manualLogSchema.safeParse({ ...base, durationMinutes }).success,
      ).toBe(false);
    }
  });

  it("rejects minutes sent as text (the action input comes from the client)", () => {
    expect(
      manualLogSchema.safeParse({ ...base, durationMinutes: "45" }).success,
    ).toBe(false);
  });

  it("limits notes to the column size", () => {
    expect(
      manualLogSchema.safeParse({ ...base, notes: "x".repeat(2001) }).success,
    ).toBe(false);
  });

  it("checks RPE and the YouTube link", () => {
    for (const rpe of [0, 11, undefined]) {
      expect(manualLogSchema.safeParse({ ...base, rpe }).success).toBe(false);
    }
    expect(
      manualLogSchema.safeParse({
        ...base,
        youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      }).success,
    ).toBe(true);
    expect(
      manualLogSchema.safeParse({ ...base, youtubeUrl: "https://example.com" })
        .success,
    ).toBe(false);
    expect(manualLogSchema.safeParse({ ...base, youtubeUrl: "" }).success).toBe(
      true,
    );
  });
});
