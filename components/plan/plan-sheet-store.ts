"use client";

import { useSyncExternalStore } from "react";

import type { IsoDate } from "@/lib/dates/iso-date";
import type { PlanItem } from "@/lib/rules/plan/types";

/** What opens the sheet: a new item (maybe at a date and hour), or one day of an item. */
export type PlanSheetRequest =
  | { mode: "new"; date?: IsoDate; hour?: number }
  | { mode: "edit"; item: PlanItem; day: IsoDate; done: boolean };

// One sheet for the app, opened from the nav's +, an empty hour or an item. Kept apart
// from the form so the navs (on every page) don't load it.
let request: PlanSheetRequest | null = null;
let openCount = 0;
const listeners = new Set<() => void>();

function setRequest(next: PlanSheetRequest | null) {
  request = next;
  if (next) openCount += 1;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function openPlanSheet(next: PlanSheetRequest = { mode: "new" }) {
  setRequest(next);
}

export function closePlanSheet() {
  setRequest(null);
}

/** The open request (null when closed) and a key that changes on every open. */
export function usePlanSheet(): {
  request: PlanSheetRequest | null;
  key: number;
} {
  const current = useSyncExternalStore(
    subscribe,
    () => request,
    () => null,
  );
  const key = useSyncExternalStore(
    subscribe,
    () => openCount,
    () => 0,
  );
  return { request: current, key };
}
