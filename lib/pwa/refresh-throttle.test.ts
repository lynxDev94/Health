import { describe, expect, it } from "vitest";

import { shouldRefresh } from "./refresh-throttle";

describe("shouldRefresh", () => {
  it("refreshes only after a minute away", () => {
    expect(shouldRefresh(59_999, 0)).toBe(false);
    expect(shouldRefresh(60_000, 0)).toBe(true);
  });
});
