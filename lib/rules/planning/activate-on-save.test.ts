import { describe, expect, it } from "vitest";

import { activateOnSave } from "./activate-on-save";

const training = [null, "gym", null, "boxing", null, null, null];
const rest = [null, null, null, null, null, null, null];

describe("activateOnSave", () => {
  it("activates the first real program over the empty default", () => {
    expect(
      activateOnSave({ savedDays: training, othersHaveTraining: [false] }),
    ).toBe(true);
  });

  it("activates it when it is the only program", () => {
    expect(
      activateOnSave({ savedDays: training, othersHaveTraining: [] }),
    ).toBe(true);
  });

  it("leaves the choice to the user once another program has training days", () => {
    expect(
      activateOnSave({
        savedDays: training,
        othersHaveTraining: [false, true],
      }),
    ).toBe(false);
  });

  it("never for an all-rest template", () => {
    expect(
      activateOnSave({ savedDays: rest, othersHaveTraining: [false] }),
    ).toBe(false);
  });
});
