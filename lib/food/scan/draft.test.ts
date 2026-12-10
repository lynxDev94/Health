import { describe, expect, it } from "vitest";

import {
  clearScanDraft,
  DRAFT_MAX_AGE_MS,
  readScanDraft,
  saveScanDraft,
  scanDraftSnapshot,
  subscribeScanDraft,
} from "./draft";

function memoryStore() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const USER = "user-1";

const DRAFT = {
  userId: USER,
  kind: "photo" as const,
  date: "2026-12-10",
  mealType: "lunch" as const,
  scanId: "scan-1",
  note: "Oil is a guess.",
  items: [
    {
      key: "scan-0",
      name: "Chicken schnitzel",
      grams: 180,
      per100: { kcal: 230, protein: 22, carbs: 10, fat: 11 },
      barcode: null,
      confidence: "medium" as const,
    },
  ],
};

describe("scan draft", () => {
  it("saves and reads back the items, never more", () => {
    const store = memoryStore();
    saveScanDraft(DRAFT, 1_000, store);
    expect(readScanDraft(scanDraftSnapshot(store), USER, 2_000)).toEqual({
      ...DRAFT,
      savedAt: 1_000,
    });
  });

  it("expires after 12 hours", () => {
    const store = memoryStore();
    saveScanDraft(DRAFT, 0, store);
    const raw = scanDraftSnapshot(store);
    expect(readScanDraft(raw, USER, DRAFT_MAX_AGE_MS)).not.toBeNull();
    expect(readScanDraft(raw, USER, DRAFT_MAX_AGE_MS + 1)).toBeNull();
  });

  it("ignores a draft from the future (a wrong clock)", () => {
    const store = memoryStore();
    saveScanDraft(DRAFT, 10 * 60_000, store);
    expect(readScanDraft(scanDraftSnapshot(store), USER, 0)).toBeNull();
  });

  it("is no one else's: a shared browser shows the other user nothing", () => {
    const store = memoryStore();
    saveScanDraft(DRAFT, 0, store);
    expect(readScanDraft(scanDraftSnapshot(store), "user-2", 0)).toBeNull();
  });

  it("is gone after clearing", () => {
    const store = memoryStore();
    saveScanDraft(DRAFT, 0, store);
    clearScanDraft(store);
    expect(readScanDraft(scanDraftSnapshot(store), USER, 0)).toBeNull();
  });

  it.each([
    ["not JSON", "{"],
    ["no items", JSON.stringify({ ...DRAFT, items: [], savedAt: 0 })],
    ["unknown kind", JSON.stringify({ ...DRAFT, kind: "video", savedAt: 0 })],
    [
      "unknown meal",
      JSON.stringify({ ...DRAFT, mealType: "brunch", savedAt: 0 }),
    ],
    [
      "an item without numbers",
      JSON.stringify({
        ...DRAFT,
        items: [{ ...DRAFT.items[0], per100: { kcal: "a lot" } }],
        savedAt: 0,
      }),
    ],
  ])("reads %s as no draft", (_label, raw) => {
    expect(readScanDraft(raw, USER, 0)).toBeNull();
  });

  it("tells subscribers when it changes", () => {
    const store = memoryStore();
    let calls = 0;
    const unsubscribe = subscribeScanDraft(() => (calls += 1));
    saveScanDraft(DRAFT, 0, store);
    clearScanDraft(store);
    unsubscribe();
    saveScanDraft(DRAFT, 0, store);
    expect(calls).toBe(2);
  });
});
