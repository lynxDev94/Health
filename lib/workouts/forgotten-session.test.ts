import { afterEach, describe, expect, it, vi } from "vitest";

import { forgottenSessionWarning } from "./forgotten-session";

describe("forgottenSessionWarning", () => {
  afterEach(() => vi.useRealTimers());

  it("is null for a session open up to 4 hours", () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-08T22:00:00Z") });
    expect(forgottenSessionWarning("2026-12-08T18:00:00Z")).toBeNull();
  });

  it("says how long a forgotten session has been open", () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-09T08:12:00Z") });
    expect(forgottenSessionWarning("2026-12-08T18:00:00Z")).toBe(
      "Open for 14 h 12 min. Finish it and confirm when you stopped.",
    );
  });
});
