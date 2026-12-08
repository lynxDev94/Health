import { describe, expect, it } from "vitest";

import { paceShort, paceText } from "./pace-text";

describe("paceText", () => {
  it("describes fat loss with the check-in note", () => {
    expect(paceText("lose", -0.4545)).toBe(
      "About 0.5 kg a week. Adjusted every 4 weeks from your weigh-ins.",
    );
  });

  it("shows two decimals for very slow paces", () => {
    expect(paceText("gain", 0.05)).toBe("About 0.05 kg a week.");
  });

  it("says maintain holds the weight", () => {
    expect(paceText("maintain", 0)).toBe(
      "Holds your weight. Check your weigh-ins weekly.",
    );
  });
});

describe("paceShort", () => {
  it("is compact and unsigned", () => {
    expect(paceShort("lose", -0.44)).toBe("~0.4 kg/wk");
    expect(paceShort("maintain", 0)).toBe("Hold");
  });
});
