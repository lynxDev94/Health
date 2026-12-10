import {
  type DraftItem,
  MEAL_TYPES,
  type MealType,
} from "@/lib/food/constants";

import type { ScanKind } from "./schema";

/**
 * The last scan result and the user's edits to it, so it can be resumed from Add food
 * ("Resume last scan") after leaving the screen. Only the items: never the photo, never
 * typed text. Kept for 12 hours, cleared by Discard and by logging the meal.
 */
export type ScanDraft = {
  /** whose scan: a shared browser never shows one user's draft to the other */
  userId: string;
  kind: ScanKind;
  date: string;
  mealType: MealType;
  scanId: string;
  note: string | null;
  items: (DraftItem & { scanId?: string })[];
  savedAt: number;
};

const KEY = "health:food-scan-draft";
export const DRAFT_MAX_AGE_MS = 12 * 60 * 60 * 1000;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const listeners = new Set<() => void>();

function storage(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Storage blocked (private mode): no drafts, the scan still works.
    return null;
  }
}

function changed() {
  for (const listener of listeners) listener();
}

export function saveScanDraft(
  draft: Omit<ScanDraft, "savedAt">,
  now = Date.now(),
  store = storage(),
): void {
  try {
    store?.setItem(KEY, JSON.stringify({ ...draft, savedAt: now }));
  } catch {
    // Full or blocked: the draft just isn't kept.
  }
  changed();
}

export function clearScanDraft(store = storage()): void {
  try {
    store?.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
  changed();
}

/** The stored draft as text (for useSyncExternalStore: a stable snapshot). */
export function scanDraftSnapshot(store = storage()): string | null {
  try {
    return store?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
}

/**
 * The user's draft, or null when there is none, it's unreadable, older than 12 hours or
 * someone else's.
 */
export function readScanDraft(
  raw: string | null,
  userId: string,
  now = Date.now(),
): ScanDraft | null {
  if (!raw) return null;
  let draft: unknown;
  try {
    draft = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isDraft(draft) || draft.userId !== userId) return null;
  if (now - draft.savedAt > DRAFT_MAX_AGE_MS || draft.savedAt > now + 60_000)
    return null;
  return draft;
}

/** For useSyncExternalStore: this tab's changes, and other tabs' (the storage event). */
export function subscribeScanDraft(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) listener();
  };
  globalThis.addEventListener?.("storage", onStorage);
  return () => {
    listeners.delete(listener);
    globalThis.removeEventListener?.("storage", onStorage);
  };
}

function isDraft(value: unknown): value is ScanDraft {
  if (typeof value !== "object" || value === null) return false;
  const draft = value as Record<string, unknown>;
  return (
    typeof draft.userId === "string" &&
    (draft.kind === "photo" ||
      draft.kind === "label" ||
      draft.kind === "text") &&
    typeof draft.date === "string" &&
    (MEAL_TYPES as readonly unknown[]).includes(draft.mealType) &&
    typeof draft.scanId === "string" &&
    (draft.note === null || typeof draft.note === "string") &&
    typeof draft.savedAt === "number" &&
    Array.isArray(draft.items) &&
    draft.items.length > 0 &&
    draft.items.every(isItem)
  );
}

function isItem(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  const per100 = item.per100 as Record<string, unknown> | null;
  return (
    typeof item.key === "string" &&
    typeof item.name === "string" &&
    typeof item.grams === "number" &&
    typeof per100 === "object" &&
    per100 !== null &&
    ["kcal", "protein", "carbs", "fat"].every(
      (key) => typeof per100[key] === "number",
    )
  );
}
