import { describe, expect, it } from "vitest";

import { isEstimatedMeal, linkedScanId } from "./constants";

describe("isEstimatedMeal", () => {
  const scanId = "00000000-0000-4000-8000-00000000f001";

  it("marks photo and text meals as estimates", () => {
    expect(isEstimatedMeal("photo", scanId)).toBe(true);
    expect(isEstimatedMeal("text", scanId)).toBe(true);
  });

  it("marks a manual meal as an estimate only when it used Estimate", () => {
    expect(isEstimatedMeal("manual", scanId)).toBe(true);
    expect(isEstimatedMeal("manual", null)).toBe(false);
  });

  it("treats a read label and a barcode as exact", () => {
    expect(isEstimatedMeal("label", scanId)).toBe(false);
    expect(isEstimatedMeal("barcode", undefined)).toBe(false);
  });
});

describe("linkedScanId", () => {
  const photoScan = "00000000-0000-4000-8000-00000000f001";
  const estimate = "00000000-0000-4000-8000-00000000f002";

  it("keeps the scan a scanned meal came from", () => {
    expect(linkedScanId("photo", photoScan, [estimate])).toBe(photoScan);
  });

  it("links a manual meal's last estimated item", () => {
    expect(linkedScanId("manual", null, [undefined, estimate, undefined])).toBe(
      estimate,
    );
    expect(linkedScanId("manual", null, [undefined])).toBeNull();
  });

  it("never links barcode or saved meals, even with an estimated item", () => {
    expect(linkedScanId("barcode", null, [estimate])).toBeNull();
    expect(linkedScanId("saved", null, [estimate])).toBeNull();
  });
});
