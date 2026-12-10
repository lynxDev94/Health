import { describe, expect, it } from "vitest";

import {
  amountInputValue,
  amountSearchRange,
  formatEuros,
  formatEurosRounded,
  formatLeft,
  parseAmountCents,
  parseWholeEuros,
} from "./amount";
import { firstFreeColor, hasCategoryNamed } from "./categories";
import { buildNoteMemory, categoryForNote } from "./note-memory";

describe("parseAmountCents", () => {
  it("accepts a comma or a dot as the decimal separator", () => {
    expect(parseAmountCents("23.40")).toBe(2340);
    expect(parseAmountCents("23,40")).toBe(2340);
    expect(parseAmountCents("23,4")).toBe(2340);
    expect(parseAmountCents("23.")).toBe(2300);
    expect(parseAmountCents("23")).toBe(2300);
    expect(parseAmountCents(" € 1200 ")).toBe(120000);
    expect(parseAmountCents("0.05")).toBe(5);
  });

  it("refuses zero, more than two decimals, thousands separators and junk", () => {
    expect(parseAmountCents("")).toBeNull();
    expect(parseAmountCents("0")).toBeNull();
    expect(parseAmountCents("0,00")).toBeNull();
    expect(parseAmountCents("1.234")).toBeNull();
    expect(parseAmountCents("1,234.50")).toBeNull();
    expect(parseAmountCents("-5")).toBeNull();
    expect(parseAmountCents("12a")).toBeNull();
    expect(parseAmountCents(".5")).toBeNull();
  });

  it("caps at €1,000,000", () => {
    expect(parseAmountCents("1000000")).toBe(100_000_000);
    expect(parseAmountCents("1000000.01")).toBeNull();
  });

  it("whole euros round down", () => {
    expect(parseWholeEuros("400,90")).toBe(40000);
    expect(parseWholeEuros("x")).toBeNull();
  });
});

describe("formatting", () => {
  it("shows cents only when there are some", () => {
    expect(formatEuros(124000)).toBe("€1,240");
    expect(formatEuros(2340)).toBe("€23.40");
    expect(formatEuros(-4000)).toBe("€40");
    expect(formatEurosRounded(5166)).toBe("€52");
    expect(formatEurosRounded(-12345)).toBe("€123");
  });

  it("shows cents for what's left under €1, so it never reads €0 over", () => {
    expect(formatLeft(-30)).toBe("€0.30");
    expect(formatLeft(-12345)).toBe("€123");
    expect(formatLeft(0)).toBe("€0");
  });

  it("puts amounts back into an input", () => {
    expect(amountInputValue(2340)).toBe("23.40");
    expect(amountInputValue(120000)).toBe("1200");
    expect(amountInputValue(2305)).toBe("23.05");
  });
});

describe("categories", () => {
  it("finds a duplicate name ignoring case and spaces", () => {
    const categories = [{ id: "1", name: "Groceries" }];
    expect(hasCategoryNamed(" groceries ", categories)).toBe(true);
    expect(hasCategoryNamed("groceries", categories, "1")).toBe(false);
    expect(hasCategoryNamed("Fun", categories)).toBe(false);
  });

  it("gives a new category an unused colour", () => {
    expect(firstFreeColor([{ color: "#C6F25B" }])).toBe("#FF7A2E");
  });
});

describe("note memory", () => {
  const live = new Set(["groceries", "eating"]);

  it("remembers the latest category per note, ignoring case and spaces", () => {
    const memory = buildNoteMemory(
      [
        { note: "Rimi", categoryId: "groceries" },
        { note: "rimi ", categoryId: "eating" },
        { note: "Wolt", categoryId: "eating" },
        { note: null, categoryId: "eating" },
      ],
      live,
    );
    expect(categoryForNote("RIMI", memory)).toBe("groceries");
    expect(categoryForNote("  wolt", memory)).toBe("eating");
    expect(categoryForNote("Lidl", memory)).toBeNull();
    expect(categoryForNote("   ", memory)).toBeNull();
  });

  it("skips categories that were deleted", () => {
    const memory = buildNoteMemory(
      [
        { note: "Cinema", categoryId: "fun" },
        { note: "Cinema", categoryId: "eating" },
      ],
      live,
    );
    expect(categoryForNote("cinema", memory)).toBe("eating");
  });
});

describe("amountSearchRange", () => {
  it("a whole number finds that euro, a decimal the exact amount", () => {
    expect(amountSearchRange("23")).toEqual({ min: 2300, max: 2399 });
    expect(amountSearchRange("23,4")).toEqual({ min: 2340, max: 2340 });
    expect(amountSearchRange("23.40")).toEqual({ min: 2340, max: 2340 });
    expect(amountSearchRange("Rimi")).toBeNull();
  });
});
