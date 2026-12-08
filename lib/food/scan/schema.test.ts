import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { scanResponseSchema, toDraftItems } from "./schema";

// The same file is validated against the Pydantic model in backend/tests/test_router.py,
// so the TypeScript and Python sides of the API can't drift apart silently.
const fixture: unknown = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL(
        "../../../backend/tests/fixtures/scan_response.json",
        import.meta.url,
      ),
    ),
    "utf8",
  ),
);

describe("scan response contract", () => {
  it("parses the shared fixture", () => {
    const parsed = scanResponseSchema.parse(fixture);
    expect(parsed.items).toHaveLength(3);
    expect(parsed.note).toBe("Oil amount is a guess.");
  });

  it("turns items into editor drafts with their confidence", () => {
    const drafts = toDraftItems(scanResponseSchema.parse(fixture));
    expect(drafts[0]).toEqual({
      key: "scan-0",
      name: "Chicken breast, grilled",
      grams: 150,
      per100: { kcal: 165, protein: 31, carbs: 0, fat: 3.6 },
      barcode: null,
      confidence: "medium",
    });
  });

  it("rejects values outside the database ranges", () => {
    const bad = structuredClone(fixture) as {
      items: { per100: { kcal: number } }[];
    };
    bad.items[0]!.per100.kcal = 1200;
    expect(scanResponseSchema.safeParse(bad).success).toBe(false);
  });
});
